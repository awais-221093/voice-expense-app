import { Timestamp, limit, orderBy, query, where } from '@react-native-firebase/firestore';

import { paths } from '@/lib/firebase';
import { addMonths, startOfDay, startOfMonth } from '@/lib/time';
import { useCollection } from '@/lib/useCollection';

import type { Entry } from './types';

/** Latest non-deleted entries. Index: deleted ASC, spentAt DESC. */
export function useRecentEntries(uid: string | null, max = 100) {
  return useCollection<Entry>(`recent:${uid}:${max}`, () =>
    uid
      ? query(
          paths.entries(uid),
          where('deleted', '==', false),
          orderBy('spentAt', 'desc'),
          limit(max),
        )
      : null,
  );
}

/** Non-deleted entries in the calendar month starting at `monthStart` (same index). */
export function useMonthEntries(uid: string | null, monthStart: Date) {
  return useCollection<Entry>(`month:${uid}:${monthStart.getTime()}`, () =>
    uid
      ? query(
          paths.entries(uid),
          where('deleted', '==', false),
          where('spentAt', '>=', Timestamp.fromDate(monthStart)),
          where('spentAt', '<', Timestamp.fromDate(addMonths(monthStart, 1))),
          orderBy('spentAt', 'desc'),
        )
      : null,
  );
}

/** The most recently created entry (deleted or not): "was anything logged today?" for the reminder. */
export function useLatestEntry(uid: string | null) {
  return useCollection<Entry>(`latest:${uid}`, () =>
    uid ? query(paths.entries(uid), orderBy('createdAt', 'desc'), limit(1)) : null,
  );
}

/** Every non-deleted loan (all time), for per-person balances. Equality-only filters: no composite index. */
export function useLoanEntries(uid: string | null) {
  return useCollection<Entry>(`loans:${uid}`, () =>
    uid
      ? query(paths.entries(uid), where('deleted', '==', false), where('type', '==', 'loan'))
      : null,
  );
}

/**
 * Every entry (deleted ones too) created since `since`: the results shown in the chat. An entry is
 * never created before its command, so the oldest loaded command's day covers them all.
 * Single-field index only.
 */
export function useEntriesSince(uid: string, since: Date | null) {
  return useCollection<Entry>(
    `since:${uid}:${since?.getTime()}`,
    () =>
      since
        ? query(paths.entries(uid), where('createdAt', '>=', Timestamp.fromDate(since)))
        : null,
    true,
  );
}

/** One entry by id (cache first, so it opens offline). */
export function useEntry(uid: string, id: string | null) {
  return useCollection<Entry>(`entry:${uid}:${id}`, () =>
    id ? query(paths.entries(uid), where('id', '==', id), limit(1)) : null,
  );
}

/** Totals count only `expense` entries (plan §6.1 DECISION). */
export function expenseTotals(entries: Entry[], now = new Date()) {
  const dayStart = startOfDay(now).getTime();
  const monthStart = startOfMonth(now).getTime();
  let today = 0;
  let month = 0;
  for (const e of entries) {
    if (e.type !== 'expense' || e.amount === null) continue;
    const t = e.spentAt.toMillis();
    if (t >= monthStart) month += e.amount;
    if (t >= dayStart) today += e.amount;
  }
  return { today, month };
}
