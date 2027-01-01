// Decides what a note means. No Firebase or React Native imports, so it is tested in Node.
import type { Timestamp } from '@react-native-firebase/firestore';

import { answerQuestion, entriesNeeded, looksLikeRequest } from '@/features/chat/answer';
import { amountFromEntries, amountPatch, parseAmount } from '@/features/chat/amount';
import { committeeFor, type Committee } from '@/features/committees/plan';
import { EDIT_DAYS, planEdit } from '@/features/chat/edit';
import type { Entry } from '@/features/entries/types';
import { askAssistant, type AssistantResult } from '@/features/llm/assistant';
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
  toTimestamp: (d: Date) => Timestamp;
  /** The ones being tracked, to link instalments and payouts. */
  committees: Committee[];
  /** The entries a request is about: every loan, or one period. */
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

const presetPlan = (cmd: NoteText, { date, ...preset }: Preset): CommandPlan => ({
  ...done(cmd),
  entries: [
    {
      ...preset,
      person: preset.person ?? null,
      spentAt: date ?? null,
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

/** Up to the end of today; an entry can also be dated tomorrow near midnight. */
const lastDays = (now: Date, days: number) => ({
  from: new Date(now.getFullYear(), now.getMonth(), now.getDate() - days),
  to: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2),
});

/**
 * The one place a note goes through: text in, everything to write back out.
 * A question or a correction is tried first only when it looks like one, so normal notes cost one AI
 * call and are read by the same prompt as ever. What the first guess misses, the other prompt tries.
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
  /** null when the message asks for nothing after all. */
  const answer = async (r: AssistantResult) => {
    if (r.intent === 'note' || r.intent === 'unknown') return null;
    try {
      const reply =
        r.intent === 'question'
          ? answerQuestion(r.question, await ctx.loadEntries(entriesNeeded(r.question, now)), {
              ...ctx,
              now,
            })
          : planEdit(r.edit, await ctx.loadEntries(lastDays(now, EDIT_DAYS)), { ...ctx, target });
      return result({ ...done(cmd), reply });
    } catch {
      return failed({ kind: 'transient', reason: 'could not load the entries' });
    }
  };

  const requestFirst = looksLikeRequest(cmd.transcript);
  if (requestFirst) {
    const asked = await askFor();
    if (asked.kind === 'transient' || asked.kind === 'fatal') return failed(asked);
    const answered = asked.kind === 'parsed' ? await answer(asked.value) : null;
    if (answered) return answered;
  }

  const note = await extractEntries({ ctx: extraction, providers, fetchImpl });
  attempts.push(...note.attempts);
  const plan = planCommandResult(note.outcome, cmd.attemptCount, Date.now());
  if (note.outcome.kind !== 'parsed') return result(plan);
  if (plan.entries.length) {
    const amount = target && !target.deleted ? amountFromEntries(plan.entries, target) : null;
    if (target && amount !== null) return result(amountPlan(cmd, target, amount));
    return result({
      ...plan,
      entries: plan.entries.map((e) => ({
        ...e,
        committeeId: committeeFor(e, cmd.transcript, ctx.committees),
      })),
    });
  }

  if (requestFirst) return result({ ...done(cmd), reply: { kind: 'help' } });
  const asked = await askFor();
  return (asked.kind === 'parsed' && (await answer(asked.value))) || result(plan);
}
