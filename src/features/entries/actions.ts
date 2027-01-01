// Entry actions with their feedback (confirm, toast, Undo), shared by every screen that lists entries.
import { router } from 'expo-router';
import { Alert } from 'react-native';

import type { EntryFilter } from '@/features/llm/assistant';
import { formatPKR } from '@/lib/money';
import { showToast } from '@/lib/toast';

import { repeatEntry, setEntriesDeleted } from './repo';
import type { Entry } from './types';

export function describeEntry(e: Entry): string {
  return [
    formatPKR(e.amount),
    e.description,
    e.source && `from ${e.source}`,
    e.type !== 'expense' && e.type,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Shows exactly these entries. Every field is named, so an older link's values never linger. */
export function openInActivity(filter: EntryFilter) {
  const params = Object.fromEntries(Object.entries(filter).map(([k, v]) => [k, v ?? undefined]));
  router.navigate({ pathname: '/activity', params: { ...params, month: undefined } });
}

/** Soft delete with an Undo snackbar. */
export function deleteWithUndo(uid: string, entry: Entry) {
  setEntriesDeleted(uid, [entry.id], true);
  showToast({
    key: `del${entry.id}${Date.now()}`,
    title: 'Entry deleted',
    lines: [describeEntry(entry)],
    action: { label: 'Undo', onPress: () => setEntriesDeleted(uid, [entry.id], false) },
  });
}

/** Asks, then adds a copy dated now (with Undo). */
export function confirmRepeat(uid: string, entry: Entry) {
  Alert.alert('Add again today?', describeEntry(entry), [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Add',
      onPress: () => {
        const id = repeatEntry(uid, entry);
        showToast({
          key: `again-${id}`,
          title: 'Added again for today',
          lines: [describeEntry(entry)],
          tone: 'success',
          action: { label: 'Undo', onPress: () => setEntriesDeleted(uid, [id], true) },
        });
      },
    },
  ]);
}
