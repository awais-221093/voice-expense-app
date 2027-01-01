// Decides what a note means. No Firebase or React Native imports, so it is tested in Node.
import { answerQuestion, entriesNeeded, looksLikeQuestion } from '@/features/chat/answer';
import { amountFromEntries, amountPatch, parseAmount } from '@/features/chat/amount';
import type { Entry } from '@/features/entries/types';
import { askAssistant, type Question } from '@/features/llm/assistant';
import type { ProviderConfig } from '@/features/llm/ask';
import { extractEntries } from '@/features/llm/extract';
import type { AttemptRecord, LlmFailure } from '@/features/llm/types';
import { localISOWithOffset } from '@/lib/time';

import { planCommandResult, type CommandPlan } from './status';
import type { Command, Preset } from './types';

export interface ResolveContext {
  knownSources: string[];
  categories: string[];
  providers: ProviderConfig[];
  timeZone: string;
  monthlyBudget: number | null;
  categoryLimits: Record<string, number>;
  /** The entries a question is about: every loan, or one period. */
  loadEntries: (what: ReturnType<typeof entriesNeeded>) => Promise<Entry[]>;
  /** The entry this message answers (`cmd.replyTo`), if any. */
  target?: Entry | null;
  fetchImpl?: typeof fetch;
}

type NoteText = Pick<Command, 'transcript' | 'createdAt' | 'attemptCount' | 'replyTo' | 'preset'>;

/** True when the phone can handle the message alone, so it also works offline. */
export const isLocal = (cmd: NoteText) =>
  !!cmd.preset || (!!cmd.replyTo && parseAmount(cmd.transcript) !== null);

/** The result without the AI, or null when the AI is needed. */
export function resolveLocally(cmd: NoteText, target: Entry | null): CommandPlan | null {
  if (cmd.preset) return presetPlan(cmd, cmd.preset);
  const amount = cmd.replyTo ? parseAmount(cmd.transcript) : null;
  if (amount === null) return null;
  if (target && !target.deleted) return amountPlan(cmd, target, amount);
  return {
    ...done(cmd),
    status: 'failed',
    statusReason: 'The entry was deleted, so the amount was not added.',
  };
}

const done = (cmd: NoteText): CommandPlan => ({
  status: 'ok',
  statusReason: null,
  attemptCount: cmd.attemptCount,
  nextRetryAt: null,
  entries: [],
});

const presetPlan = (cmd: NoteText, preset: Preset): CommandPlan => ({
  ...done(cmd),
  entries: [
    {
      ...preset,
      person: preset.person ?? null,
      spentAt: null,
      confidence: null,
      issues: [],
      needsReview: false,
      reviewReason: null,
    },
  ],
});

const amountPlan = (cmd: NoteText, target: Entry, amount: number): CommandPlan => ({
  ...done(cmd),
  reply: { kind: 'edit', entryId: target.id, ...amountPatch(target, amount) },
});

/**
 * The one place a note goes through: text in, everything to write back out.
 * A question is tried first only when it looks like one, so normal notes cost one AI call and are
 * read by the same prompt as ever. Whatever the first guess misses, the other prompt gets a try.
 */
export async function resolveNote(
  cmd: NoteText,
  { providers, fetchImpl, target, ...ctx }: ResolveContext,
): Promise<{ attempts: AttemptRecord[]; plan: CommandPlan }> {
  const now = cmd.createdAt.toDate();
  const extraction = {
    transcript: cmd.transcript,
    knownSources: ctx.knownSources,
    categories: ctx.categories,
    // Relative dates ("yesterday") are relative to when it was said, not when it is processed.
    nowISO: localISOWithOffset(now),
    timeZone: ctx.timeZone,
  };
  const attempts: AttemptRecord[] = [];
  const result = (plan: CommandPlan) => ({
    attempts,
    plan: { ...plan, attemptCount: cmd.attemptCount + 1 },
  });
  const failed = (outcome: LlmFailure) =>
    result(planCommandResult(outcome, cmd.attemptCount, Date.now()));

  const askFor = async () => {
    const r = await askAssistant(extraction, providers, fetchImpl);
    attempts.push(...r.attempts);
    return r.outcome;
  };
  const answer = async (q: Question) => {
    try {
      const entries = await ctx.loadEntries(entriesNeeded(q, now));
      return result({ ...done(cmd), reply: answerQuestion(q, entries, { ...ctx, now }) });
    } catch {
      return failed({ kind: 'transient', reason: 'could not load the entries' });
    }
  };

  const questionFirst = looksLikeQuestion(cmd.transcript);
  if (questionFirst) {
    const asked = await askFor();
    if (asked.kind === 'transient' || asked.kind === 'fatal') return failed(asked);
    if (asked.kind === 'parsed' && asked.value.intent === 'question')
      return answer(asked.value.question);
  }

  const note = await extractEntries({ ctx: extraction, providers, fetchImpl });
  attempts.push(...note.attempts);
  const plan = planCommandResult(note.outcome, cmd.attemptCount, Date.now());
  if (note.outcome.kind !== 'parsed') return result(plan);
  if (plan.entries.length) {
    const amount = target && !target.deleted ? amountFromEntries(plan.entries, target) : null;
    return result(target && amount !== null ? amountPlan(cmd, target, amount) : plan);
  }

  if (questionFirst) return result({ ...done(cmd), reply: { kind: 'help' } });
  const asked = await askFor();
  return asked.kind === 'parsed' && asked.value.intent === 'question'
    ? answer(asked.value.question)
    : result(plan);
}
