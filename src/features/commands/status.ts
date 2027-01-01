// Pure status rules (plan §4 "Status lifecycle"). No Firebase imports, so it is easy to test.
import {
  PROVIDER_IDS,
  type ExtractionOutcome,
  type ParsedEntry,
  type ProviderId,
} from '@/features/llm/types';

import type { CommandStatus, StoredReply } from './types';

/** Wait after the 1st, 2nd, 3rd, 4th transient failure. The 5th failure gives up. */
export const BACKOFF_MS = [30_000, 120_000, 600_000, 3_600_000];
export const MAX_ATTEMPTS = 5;

export interface EntryDraft extends ParsedEntry {
  needsReview: boolean;
  reviewReason: string | null;
  recurringId?: string | null;
  committeeId?: string | null;
}

export interface CommandPlan {
  status: CommandStatus;
  statusReason: string | null;
  attemptCount: number;
  /** epoch ms, or null when no automatic retry is planned. */
  nextRetryAt: number | null;
  entries: EntryDraft[];
  /** Set when the message did something other than add entries. */
  reply?: StoredReply;
}

export function planCommandResult(
  outcome: ExtractionOutcome,
  prevAttempts: number,
  now: number,
): CommandPlan {
  const attemptCount = prevAttempts + 1;
  const base = { attemptCount, nextRetryAt: null, entries: [] as EntryDraft[] };

  switch (outcome.kind) {
    case 'parsed': {
      const entries = outcome.entries.map((e) => {
        const reasons = [...e.issues, ...(outcome.notes ? [outcome.notes] : [])];
        return { ...e, needsReview: reasons.length > 0, reviewReason: reasons.join('; ') || null };
      });
      if (!entries.length) {
        return {
          ...base,
          status: 'needs_review',
          statusReason: outcome.notes ?? 'no entries found',
        };
      }
      const flagged = entries.find((e) => e.needsReview);
      return {
        ...base,
        entries,
        status: flagged ? 'needs_review' : 'ok',
        statusReason: flagged?.reviewReason ?? null,
      };
    }
    case 'invalid_json':
      return { ...base, status: 'needs_review', statusReason: outcome.reason };
    case 'fatal':
      return { ...base, status: 'failed', statusReason: outcome.reason };
    case 'transient':
      if (attemptCount >= MAX_ATTEMPTS) {
        return {
          ...base,
          status: 'failed',
          statusReason: `gave up after ${attemptCount} tries: ${outcome.reason}`,
        };
      }
      return {
        ...base,
        status: 'pending',
        statusReason: outcome.reason,
        nextRetryAt: now + BACKOFF_MS[attemptCount - 1],
      };
  }
}

/**
 * What a note without a result yet is waiting for.
 * Offline comes first: a note made offline has 0 attempts but nothing is working on it yet.
 */
export function pendingLabel(
  cmd: { attemptCount: number; nextRetryAt: { toMillis(): number } | null },
  online: boolean,
  now: Date,
): string {
  if (!online) return 'Saved — will process when online';
  if (!cmd.attemptCount || !cmd.nextRetryAt) return 'Understanding…';
  // Backing off after a transient failure while online (e.g. rate limit).
  const min = Math.ceil((cmd.nextRetryAt.toMillis() - now.getTime()) / 60_000);
  return min <= 1 ? 'Retrying in a moment' : `Retrying in ${min} min`;
}

const PROVIDER_NAME: Record<ProviderId, string> = {
  groq: 'Groq',
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Gemini',
};
const PROVIDER = PROVIDER_IDS.join('|');
const providerIn = (reason: string) =>
  PROVIDER_NAME[reason.match(new RegExp(`\\b(${PROVIDER})\\b`))?.[1] as ProviderId] ??
  'the AI provider';

/** True when the fix is in Profile (API key or model name), not in the note itself. */
export function isSetupProblem(reason: string | null): boolean {
  return !!reason && (/API key/.test(reason) || /HTTP (400|404)/.test(reason));
}

/**
 * Plain-language version of a stored `statusReason` for the UI. The raw reason stays in
 * Firestore and the debug log; LLM notes (already human text) pass through unchanged.
 */
export function describeReason(reason: string | null): string {
  if (!reason) return 'Something went wrong.';
  const provider = providerIn(reason);
  if (new RegExp(`no (${PROVIDER}) API key`).test(reason))
    return `Add your ${provider} API key in Profile.`;
  if (reason.includes('invalid API key'))
    return `Your ${provider} API key was rejected. Check it in Profile.`;
  if (/HTTP (400|404)/.test(reason))
    return `The ${provider} model name looks wrong. Check it in Profile.`;
  if (reason.startsWith('gave up after'))
    return "Couldn't reach the AI service after several tries.";
  if (reason === 'invalid JSON' || reason === 'invalid JSON shape')
    return "The AI's reply couldn't be read. Retry or fix it manually.";
  if (reason === 'no entries found') return 'No amount or item was found in this note.';
  return reason;
}
