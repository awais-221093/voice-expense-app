import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { EntryForm } from '@/components/EntryForm';
import { AppText, Button } from '@/components/ui';
import { useCommand } from '@/features/commands/hooks';
import { createManualEntry } from '@/features/commands/repo';
import { deleteWithUndo } from '@/features/entries/actions';
import { useEntry } from '@/features/entries/hooks';
import { updateEntry } from '@/features/entries/repo';
import { auth } from '@/lib/firebase';
import { spacing, useTheme } from '@/theme';

export default function EntryScreen() {
  const uid = auth.currentUser?.uid;
  return uid ? <EntryDetails uid={uid} /> : null;
}

/** /entry?id=… edits an entry; /entry?commandId=… adds one by hand for a note that failed. */
function EntryDetails({ uid }: { uid: string }) {
  const c = useTheme();
  const { id, commandId } = useLocalSearchParams<{ id?: string; commandId?: string }>();
  const entries = useEntry(uid, id ?? null);
  const commands = useCommand(uid, id ? null : (commandId ?? null));
  const entry = entries.data[0];
  const command = commands.data[0];

  // The form keeps its own state from here on, so later snapshots never overwrite typing.
  if (entry)
    return (
      <EntryForm
        uid={uid}
        target={{ kind: 'edit', entry }}
        onSave={(fields) => updateEntry(uid, entry.id, fields)}
        onDelete={() => deleteWithUndo(uid, entry)}
        onClose={() => router.back()}
      />
    );
  if (command)
    return (
      <EntryForm
        uid={uid}
        target={{ kind: 'manual', command }}
        onSave={(fields) => createManualEntry(uid, command, fields)}
        onClose={() => router.back()}
      />
    );

  const loading = id ? entries.loading : !!commandId && commands.loading;
  return (
    <View style={[styles.center, { backgroundColor: c.background }]}>
      {loading ? (
        <ActivityIndicator color={c.primary} />
      ) : (
        <>
          <AppText muted>{entries.error ?? commands.error ?? 'This entry was not found.'}</AppText>
          <Button title="Go back" kind="secondary" onPress={() => router.back()} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
});
