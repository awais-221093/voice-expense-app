// Repeating entries: when they are due. Pure, tested in Node.
import type { Preset } from '@/features/commands/types';
import type { EntryFields } from '@/features/entries/types';
import { isISODate, localISODate, parseISODate } from '@/lib/time';

/** settings/app → `recurring.{id}` (docs/DATA_MODEL.md). Days are local "YYYY-MM-DD". */
export interface Repeat {
  id: string;
  fields: Preset;
  every: 'week' | 'month';
  /** The first due day. Monthly ones keep its day of the month (the 31st = the last day of a short month). */
  start: string;
  /** The last due day that was added or skipped. */
  handledUntil: string | null;
  /** false = stopped. Kept, because entries point to it. */
  active: boolean;
  /** Ends after this many (committees). */
  times?: number;
  /** Set when it is a committee's instalment (see `committeeRepeat`). */
  committeeId?: string;
}

/** The part of an entry that repeats. */
export const presetOf = (e: Omit<EntryFields, 'spentAt'>): Preset => ({
  type: e.type,
  direction: e.direction,
  amount: e.amount,
  description: e.description,
  source: e.source,
  category: e.category,
  person: e.person ?? null,
});

/** Older missed days are not asked any more: after a long break that would be a wall of questions. */
const LOOK_BACK_DAYS = 62;

/** The running ones. The map comes from Firestore, so broken items are left out. */
export const activeRepeats = (all: Record<string, Repeat> | undefined): Repeat[] =>
  Object.values(all ?? {}).filter(
    (r) => r?.active && isISODate(r.start) && typeof r.fields?.amount === 'number',
  );

function occurrence({ start, every }: Repeat, n: number): string {
  const d = parseISODate(start);
  if (every === 'week')
    return localISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n));
  const lastDay = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return localISODate(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), lastDay)));
}

/**
 * The next `count` days that were not added or skipped yet, oldest first (so missed ones come
 * first). `paid` = how many are paid already, also when told by voice. Fewer when it ends.
 */
export function nextDue(r: Repeat, now: Date, count = 1, paid = 0): string[] {
  const oldest = localISODate(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - LOOK_BACK_DAYS),
  );
  const days: string[] = [];
  for (let n = paid; days.length < count && n < (r.times ?? Infinity); n++) {
    const day = occurrence(r, n);
    if (day >= oldest && day > (r.handledUntil ?? '')) days.push(day);
  }
  return days;
}

/** Repeat id → how many are paid already. */
type Paid = Record<string, number>;

export interface Due {
  repeat: Repeat;
  day: string;
}

/** What to ask about now: one at a time, the oldest first. */
export function dueNow(repeats: Repeat[], now: Date, paid: Paid = {}): Due | undefined {
  const today = localISODate(now);
  return repeats
    .map((repeat) => ({ repeat, day: nextDue(repeat, now, 1, paid[repeat.id])[0] }))
    .filter((d) => d.day && d.day <= today)
    .sort((a, b) =>
      a.day === b.day ? (a.repeat.id < b.repeat.id ? -1 : 1) : a.day < b.day ? -1 : 1,
    )[0];
}

const NOTIFY_HOUR = 9;

/** One notification per due day, for the next two of each (rescheduled whenever the app opens). */
export function planNotifications(repeats: Repeat[], now: Date, paid: Paid = {}) {
  return repeats.flatMap((r) =>
    nextDue(r, now, 4, paid[r.id])
      .map((day) => {
        const date = parseISODate(day);
        date.setHours(NOTIFY_HOUR);
        return { id: `${r.id}-${day}`, date, name: r.fields.description ?? 'A repeating entry' };
      })
      .filter((n) => n.date > now)
      .slice(0, 2),
  );
}

/** "Every month on the 31st", "Every Monday" */
export function describeRepeat({ every, start }: Pick<Repeat, 'every' | 'start'>): string {
  const d = parseISODate(start);
  if (every === 'week') return `Every ${d.toLocaleDateString('en-GB', { weekday: 'long' })}`;
  const n = d.getDate();
  const suffix = n > 10 && n < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `Every month on the ${n}${suffix}`;
}
