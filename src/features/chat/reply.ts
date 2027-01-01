// The app's reply to a note, derived from live data (nothing extra is stored in Firestore).
import { describeReason, isSetupProblem, pendingLabel } from '@/features/commands/status';
import type { Command } from '@/features/commands/types';
import { expenseTotals } from '@/features/entries/insights';
import { describeChange } from '@/features/entries/patch';
import type { Entry } from '@/features/entries/types';
import { formatPKR } from '@/lib/money';

export interface Reply {
  /** ask = saved, but the amount is missing and the app is asking for it. */
  state: 'pending' | 'saved' | 'ask' | 'answer' | 'review' | 'failed';
  title: string;
  detail?: string;
  lines?: string[];
  /** The fix is in Profile (API key, model name), not in the note. */
  setupProblem?: boolean;
}

const HELP = [
  '“How much did I spend on food this month?”',
  '“How much does Ali owe me?”',
  '“When did I last buy medicine?”',
  '“Make the last one 250”',
];

/** A note that is only in memory (see features/storage). */
export const NOT_SAVED: Reply = {
  state: 'review',
  title: 'Not saved yet: your phone is full',
  detail: 'Free up space and keep the app open. It saves by itself.',
};
/** Saved, but the app waits with the rest: its result couldn't be saved. */
export const WAITING_FOR_SPACE: Reply = {
  state: 'pending',
  title: 'Waiting for free space on your phone',
};

/** The question for an entry without an amount. */
export const askAmount = (e: Entry) => `How much for ${e.description ?? 'it'}?`;

/** `entries` = every entry of this command, deleted ones included. */
export function replyTo(cmd: Command, entries: Entry[], online: boolean, now: Date): Reply {
  const r = cmd.reply;
  if (r?.kind === 'edit') {
    if (r.after.deleted) return { state: 'saved', title: 'Entry deleted' };
    if (r.after.amount && r.before.amount === null)
      return { state: 'saved', title: 'Amount added' };
    return { state: 'saved', title: 'Entry updated', lines: describeChange(r.before, r.after) };
  }
  if (r?.kind === 'choose')
    return {
      state: 'ask',
      title: r.options[0].after.deleted
        ? 'Which one should I delete?'
        : 'Which one should I change?',
    };
  if (r?.kind === 'answer')
    return { state: 'answer', title: r.title, detail: r.detail, lines: r.lines };
  if (r?.kind === 'help')
    return {
      state: 'answer',
      title: "I didn't understand that",
      detail: 'Try:',
      lines: HELP,
    };
  const live = entries.filter((e) => !e.deleted);
  if (cmd.entryIds.length) {
    if (entries.length && !live.length) return { state: 'saved', title: 'Record deleted' };
    const missing = live.find((e) => e.amount === null);
    if (missing) return { state: 'ask', title: askAmount(missing) };
    const flagged = live.find((e) => e.needsReview);
    if (flagged)
      return {
        state: 'review',
        title: 'Added, but please check it',
        detail: flagged.reviewReason ?? undefined,
      };
    return {
      state: 'saved',
      title:
        live.length > 1 ? `${live.length} records added successfully` : 'Record added successfully',
    };
  }
  if (cmd.status === 'pending')
    return {
      state: 'pending',
      title: pendingLabel(cmd, online, now),
      // Backing off: the stored reason is technical ("HTTP 429"), so say it plainly.
      detail:
        online && cmd.statusReason ? "The AI service is busy or can't be reached." : undefined,
    };
  return {
    state: 'failed',
    title: cmd.status === 'failed' ? 'Failed to add the record' : "Couldn't add a record",
    detail: describeReason(cmd.statusReason),
    setupProblem: isSetupProblem(cmd.statusReason),
  };
}

/** Where the newest expense leaves you, e.g. "Today ₨ 850 · ₨ 4,200 left this month". */
export function totalsLine(entries: Entry[], budget: number | null, now: Date): string {
  const { today, month } = expenseTotals(entries, now);
  const rest =
    budget === null
      ? `This month ${formatPKR(month)}`
      : month <= budget
        ? `${formatPKR(budget - month)} left this month`
        : `${formatPKR(month - budget)} over budget this month`;
  return `Today ${formatPKR(today)} · ${rest}`;
}
