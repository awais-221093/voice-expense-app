import { Timestamp, limit, orderBy, query, where } from '@react-native-firebase/firestore';

import { paths } from '@/lib/firebase';
import { addMonths } from '@/lib/time';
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

/** Non-deleted entries from `from` up to (not including) `to` (same index). */
export function useEntriesBetween(uid: string | null, from: Date, to: Date) {
  return useCollection<Entry>(`between:${uid}:${from.getTime()}:${to.getTime()}`, () =>
    uid
      ? query(
          paths.entries(uid),
          where('deleted', '==', false),
          where('spentAt', '>=', Timestamp.fromDate(from)),
          where('spentAt', '<', Timestamp.fromDate(to)),
          orderBy('spentAt', 'desc'),
        )
      : null,
  );
}

/** Non-deleted entries in the calendar month starting at `monthStart`. */
export const useMonthEntries = (uid: string | null, monthStart: Date) =>
  useEntriesBetween(uid, monthStart, addMonths(monthStart, 1));

/** Non-deleted entries dated `from` or later (same index). */
export function useEntriesFrom(uid: string, from: Date) {
  return useCollection<Entry>(`from:${uid}:${from.getTime()}`, () =>
    query(
      paths.entries(uid),
      where('deleted', '==', false),
      where('spentAt', '>=', Timestamp.fromDate(from)),
      orderBy('spentAt', 'desc'),
    ),
  );
}

/** The most recently created entry (deleted or not): "was anything logged today?" for the reminder. */
export function useLatestEntry(uid: string | null) {
  return useCollection<Entry>(`latest:${uid}`, () =>
    uid ? query(paths.entries(uid), orderBy('createdAt', 'desc'), limit(1)) : null,
  );
}

/** Every non-deleted entry of a type (all time), for balances. Equality-only filters: no composite index. */
export function useTypeEntries(uid: string | null, type: 'loan' | 'committee') {
  return useCollection<Entry>(`${type}:${uid}`, () =>
    uid
      ? query(paths.entries(uid), where('deleted', '==', false), where('type', '==', type))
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
      since ? query(paths.entries(uid), where('createdAt', '>=', Timestamp.fromDate(since))) : null,
    true,
  );
}

/** One entry by id (cache first, so it opens offline). */
export function useEntry(uid: string, id: string | null) {
  return useCollection<Entry>(`entry:${uid}:${id}`, () =>
    id ? query(paths.entries(uid), where('id', '==', id), limit(1)) : null,
  );
}
