import { Timestamp } from '@react-native-firebase/firestore';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { EntryForm } from '@/components/EntryForm';
import { useEntry } from '@/features/entries/hooks';
import type { EntryFields } from '@/features/entries/types';
import { ensurePermission } from '@/features/reminder/notifications';
import { nextDue, presetOf, type Repeat } from '@/features/repeats/plan';
import { useSettings } from '@/features/settings/store';
import { auth } from '@/lib/firebase';
import { localISODate, parseISODate } from '@/lib/time';
import { showToast } from '@/lib/toast';

export default function RepeatScreen() {
  const uid = auth.currentUser?.uid;
  return uid ? <RepeatDetails uid={uid} /> : null;
}

/** /repeat adds one, /repeat?entryId=… starts from an entry, /repeat?id=… changes one. */
function RepeatDetails({ uid }: { uid: string }) {
  const { id, entryId } = useLocalSearchParams<{ id?: string; entryId?: string }>();
  const existing = useSettings((s) => (id ? s.settings.recurring[id] : undefined));
  const save = useSettings((s) => s.saveItem);
  const entries = useEntry(uid, entryId ?? null);
  const [openedAt] = useState(() => new Date());
  // The form keeps its own state, so it must start with the entry in place.
  if (entryId && entries.loading) return null;

  const entry = entries.data.at(0);
  // From an entry: the same day of the next month, never a day that is already over.
  const anchor: Repeat | undefined =
    existing ??
    (entry && {
      id: '',
      fields: presetOf(entry),
      every: 'month',
      start: localISODate(entry.spentAt.toDate()),
      handledUntil: max(localISODate(entry.spentAt.toDate()), yesterday(openedAt)),
      active: true,
    });
  const due = anchor ? parseISODate(nextDue(anchor, openedAt)[0]) : openedAt;
  const fields: EntryFields = {
    type: 'expense',
    direction: 'outflow',
    amount: null,
    description: null,
    source: 'salary',
    category: 'bills',
    person: null,
    ...anchor?.fields,
    spentAt: Timestamp.fromDate(due),
  };

  function onSave(saved: EntryFields, every: Repeat['every'] = 'month') {
    const day = localISODate(saved.spentAt.toDate());
    // Same day as shown: keep the original start, so "the 31st" survives an edit made in February.
    const same = anchor?.every === every && day === localISODate(due) ? anchor : undefined;
    save('recurring', {
      id: existing?.id ?? `r${Date.now().toString(36)}`,
      fields: presetOf(saved),
      every,
      start: same?.start ?? day,
      handledUntil: same?.handledUntil ?? null,
      active: true,
    });
    // Asked here, where it makes sense. Without it the chat still asks on the day.
    void ensurePermission().catch(() => false);
    showToast({ key: `repeat-${day}`, title: 'Repeating entry saved', tone: 'success' });
  }

  return (
    <EntryForm
      uid={uid}
      target={{ kind: 'repeat', fields, every: existing?.every ?? 'month' }}
      onSave={onSave}
      onDelete={
        existing &&
        (() => {
          save('recurring', { ...existing, active: false });
          showToast({
            key: `stop-${existing.id}`,
            title: 'Stopped repeating',
            lines: ['Entries already added stay.'],
            action: { label: 'Undo', onPress: () => save('recurring', existing) },
          });
        })
      }
      onClose={() => router.back()}
    />
  );
}

const max = (a: string, b: string) => (a > b ? a : b);
const yesterday = (now: Date) =>
  localISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
