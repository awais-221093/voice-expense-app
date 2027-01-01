import {
  Timestamp,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '@react-native-firebase/firestore';

import { save } from '@/features/storage/save';
import { db, paths } from '@/lib/firebase';

import type { Entry, EntryFields, EntryPatch } from './types';

/** One entry, from the phone's cache when it is there (instant, and works offline). */
export async function getEntry(uid: string, id: string): Promise<Entry | null> {
  const ref = paths.entry(uid, id);
  const snap = await getDocFromCache(ref).catch(() => getDoc(ref));
  return (snap.data() as Entry | undefined) ?? null;
}

/** Non-deleted entries once, for a question: every loan, or `from` up to (not including) `to`. */
export async function findEntries(
  uid: string,
  what: 'all' | 'loans' | { from: Date; to: Date },
): Promise<Entry[]> {
  const live = where('deleted', '==', false);
  const snap = await getDocs(
    what === 'all'
      ? query(paths.entries(uid), live)
      : what === 'loans'
        ? query(paths.entries(uid), live, where('type', '==', 'loan'))
        : query(
            paths.entries(uid),
            live,
            where('spentAt', '>=', Timestamp.fromDate(what.from)),
            where('spentAt', '<', Timestamp.fromDate(what.to)),
            orderBy('spentAt', 'desc'),
          ),
  );
  return snap.docs.map((d) => d.data() as Entry);
}

/** User edit: only current fields change; `original` is never touched (rules enforce it too). */
export function updateEntry(uid: string, id: string, fields: EntryFields) {
  patchEntry(uid, id, {
    ...fields,
    direction: fields.type === 'expense' ? 'outflow' : fields.direction,
    // A human looked at it, so it no longer needs review.
    needsReview: false,
  });
}

/** What every user edit writes (docs/DATA_MODEL.md). */
export const editFields = (patch: EntryPatch, now = Timestamp.now()) => ({
  ...patch,
  edited: true,
  editedAt: now,
  updatedAt: now,
});

/** Changes only these fields, so a "please check" flag stays until the flagged part is fixed. */
export function patchEntry(uid: string, id: string, patch: EntryPatch) {
  save('patch entry', () => updateDoc(paths.entry(uid, id), editFields(patch)));
}

/** Soft delete / restore (Undo). No hard deletes anywhere. */
export function setEntriesDeleted(uid: string, ids: string[], deleted: boolean) {
  if (!ids.length) return;
  const now = Timestamp.now();
  const batch = writeBatch(db);
  ids.forEach((id) => batch.update(paths.entry(uid, id), { deleted, updatedAt: now }));
  save(deleted ? 'delete entries' : 'restore entries', () => batch.commit());
}

/** Auto-created income entry when the user confirms their salary arrived. */
export function createSalaryEntry(uid: string, amount: number, monthDate: Date) {
  const ref = doc(paths.entries(uid));
  const now = Timestamp.now();
  const spentAt = Timestamp.fromDate(monthDate);
  save('create salary entry', () =>
    setDoc(ref, {
      id: ref.id,
      commandId: null,
      // Not `income`: that isn't a type in the data model, so the rules would reject the write.
      type: 'other',
      direction: 'inflow',
      amount,
      description: 'Monthly salary',
      source: 'salary',
      category: null,
      person: null,
      spentAt,
      currency: 'PKR',
      needsReview: false,
      reviewReason: null,
      confidence: null,
      edited: false,
      editedAt: null,
      original: null,
      deleted: false,
      createdAt: now,
      updatedAt: now,
    }),
  );
  return ref.id;
}

/** "Add again today": a copy of the entry dated now. Typed by the user, so no command and no original. */
export function repeatEntry(uid: string, entry: Entry): string {
  const ref = doc(paths.entries(uid));
  const now = Timestamp.now();
  const fields: EntryFields = {
    type: entry.type,
    direction: entry.direction,
    amount: entry.amount,
    description: entry.description,
    source: entry.source,
    category: entry.category,
    person: entry.person ?? null,
    spentAt: now,
  };
  save('repeat entry', () =>
    setDoc(ref, {
      id: ref.id,
      commandId: null,
      ...fields,
      currency: 'PKR',
      needsReview: false,
      reviewReason: null,
      confidence: null,
      edited: true,
      editedAt: now,
      original: null,
      deleted: false,
      createdAt: now,
      updatedAt: now,
    }),
  );
  return ref.id;
}
