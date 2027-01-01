// The app's reply to a note, derived from live data (nothing extra is stored in Firestore).
import { describeReason, isSetupProblem, pendingLabel } from '@/features/commands/status';
import type { Command } from '@/features/commands/types';
import { expenseTotals } from '@/features/entries/insights';
import type { Entry } from '@/features/entries/types';
import { formatPKR } from '@/lib/money';

export interface Reply {
  state: 'pending' | 'saved' | 'review' | 'failed';
  title: string;
  detail?: string;
  /** The fix is in Profile (API key, model name), not in the note. */
  setupProblem?: boolean;
}

/** `entries` = every entry of this command, deleted ones included. */
export function replyTo(cmd: Command, entries: Entry[], online: boolean, now: Date): Reply {
  const live = entries.filter((e) => !e.deleted);
  if (cmd.entryIds.length) {
    if (entries.length && !live.length) return { state: 'saved', title: 'Record deleted' };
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
export function totalsLine(monthEntries: Entry[], budget: number | null, now: Date): string {
  const { today, month } = expenseTotals(monthEntries, now);
  const rest =
    budget === null
      ? `This month ${formatPKR(month)}`
      : month <= budget
        ? `${formatPKR(budget - month)} left this month`
        : `${formatPKR(month - budget)} over budget this month`;
  return `Today ${formatPKR(today)} · ${rest}`;
}
