// Decides what a note means. No Firebase or React Native imports, so it is tested in Node.
import { amountFromEntries, amountPatch, parseAmount } from '@/features/chat/amount';
import type { Entry } from '@/features/entries/types';
import type { ProviderConfig } from '@/features/llm/ask';
import { extractEntries } from '@/features/llm/extract';
import type { AttemptRecord } from '@/features/llm/types';
import { localISOWithOffset } from '@/lib/time';

import { planCommandResult, type CommandPlan } from './status';
import type { Command, Preset } from './types';

export interface ResolveContext {
  knownSources: string[];
  categories: string[];
  providers: ProviderConfig[];
  timeZone: string;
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

/** The one place a note goes through: text in, everything to write back out. */
export async function resolveNote(
  cmd: NoteText,
  { providers, fetchImpl, target, ...lists }: ResolveContext,
): Promise<{ attempts: AttemptRecord[]; plan: CommandPlan }> {
  const { attempts, outcome } = await extractEntries({
    ctx: {
      ...lists,
      transcript: cmd.transcript,
      // Relative dates ("yesterday") are relative to when it was said, not when it is processed.
      nowISO: localISOWithOffset(cmd.createdAt.toDate()),
    },
    providers,
    fetchImpl,
  });
  const plan = planCommandResult(outcome, cmd.attemptCount, Date.now());
  const amount = target && !target.deleted ? amountFromEntries(plan.entries, target) : null;
  return { attempts, plan: target && amount !== null ? amountPlan(cmd, target, amount) : plan };
}
