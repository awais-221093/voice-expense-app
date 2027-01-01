// The Sunday summary in the chat. Worked out from the entries, so later edits show. Pure, tested in Node.
import { monthInsights, relativeChange } from '@/features/entries/insights';
import type { Entry } from '@/features/entries/types';
import type { EntryFilter } from '@/features/llm/assistant';
import { formatPeriod } from '@/features/entries/filter';
import { formatPKR } from '@/lib/money';
import { localISODate } from '@/lib/time';

/** Sunday, 8 pm: the week is nearly over and there is still time to add what is missing. */
const SUMMARY_HOUR = 20;

export interface WeekSummary {
  id: string;
  /** When it appears in the chat. */
  at: Date;
  title: string;
  detail: string;
  lines: string[];
  filter: EntryFilter;
}

const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monday = (d: Date) => plusDays(d, -((d.getDay() + 6) % 7));

/**
 * One summary per finished week (Monday to Sunday), newest first, as far back as `loadedFrom`:
 * the first day `entries` covers completely. Weeks without spending or income are left out.
 */
export function weekSummaries(entries: Entry[], loadedFrom: Date, now: Date): WeekSummary[] {
  const live = entries.filter((e) => !e.deleted && e.amount !== null);
  const inWeek = (start: Date) => {
    const from = start.getTime();
    const to = plusDays(start, 7).getTime();
    return live.filter((e) => e.spentAt.toMillis() >= from && e.spentAt.toMillis() < to);
  };
  const result: WeekSummary[] = [];
  for (let start = monday(now); start >= loadedFrom; start = plusDays(start, -7)) {
    const sunday = plusDays(start, 6);
    const at = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate(), SUMMARY_HOUR);
    if (at > now) continue;
    const week = monthInsights(inWeek(start), start, now);
    const income = week.byType.other.inflow;
    if (!week.spent && !income) continue;

    const before = plusDays(start, -7);
    const change =
      before >= loadedFrom
        ? relativeChange(week.spent, monthInsights(inWeek(before), before, now).spent)
        : null;
    const [top] = week.byCategory;
    const from = localISODate(start);
    const to = localISODate(sunday);
    result.push({
      id: `week-${from}`,
      at,
      title: `Your week: ${formatPKR(week.spent)} spent`,
      detail: formatPeriod(from, to),
      lines: [
        top && `Most on ${top.label}: ${formatPKR(top.amount)}`,
        change !== null && compare(change),
        income > 0 && `Money in: ${formatPKR(income)}`,
      ].filter((l) => typeof l === 'string'),
      filter: {
        type: null,
        direction: null,
        category: null,
        source: null,
        person: null,
        text: null,
        from,
        to,
      },
    });
  }
  return result;
}

function compare(change: number): string {
  const pct = Math.round(Math.abs(change) * 100);
  if (!pct) return 'About the same as the week before';
  return `${pct}% ${change > 0 ? 'more' : 'less'} than the week before`;
}
