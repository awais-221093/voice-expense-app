import { Timestamp } from '@react-native-firebase/firestore';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { EntryForm } from '@/components/EntryForm';
import { AppText, Button } from '@/components/ui';
import { useCommand } from '@/features/commands/hooks';
import { createManualEntry } from '@/features/commands/repo';
import { committeeRepeat } from '@/features/committees/plan';
import { deleteWithUndo } from '@/features/entries/actions';
import { useEntry } from '@/features/entries/hooks';
import { updateEntry } from '@/features/entries/repo';
import { addDue } from '@/features/repeats/actions';
import { presetOf } from '@/features/repeats/plan';
import { useSettings } from '@/features/settings/store';
import { auth } from '@/lib/firebase';
import { isISODate, localISODate, parseISODate } from '@/lib/time';
import { spacing, useTheme } from '@/theme';

export default function EntryScreen() {
  const uid = auth.currentUser?.uid;
  return uid ? <EntryDetails uid={uid} /> : null;
}

/**
 * /entry?id=… edits an entry; /entry?commandId=… adds one by hand for a note that failed;
 * /entry?repeatId=…&day=… changes a due repeating entry before adding it.
 */
function EntryDetails({ uid }: { uid: string }) {
  const c = useTheme();
  const { id, commandId, repeatId, day } = useLocalSearchParams<{
    id?: string;
    commandId?: string;
    repeatId?: string;
    day?: string;
  }>();
  const { recurring, committees } = useSettings((s) => s.settings);
  const entries = useEntry(uid, id ?? null);
  const commands = useCommand(uid, id ? null : (commandId ?? null));
  const entry = entries.data[0];
  const command = commands.data[0];

  const committee = repeatId ? committees[repeatId] : undefined;
  const due =
    !isISODate(day) || !repeatId
      ? undefined
      : committee
        ? committeeRepeat(committee)
        : recurring[repeatId];
  if (due && isISODate(day))
    return (
      <EntryForm
        uid={uid}
        target={{
          kind: 'due',
          fields: { ...due.fields, spentAt: Timestamp.fromDate(parseISODate(day)) },
        }}
        onSave={(fields) =>
          addDue(uid, { repeat: due, day }, presetOf(fields), localISODate(fields.spentAt.toDate()))
        }
        onClose={() => router.back()}
      />
    );

  // The form keeps its own state from here on, so later snapshots never overwrite typing.
  if (entry)
    return (
      <EntryForm
        uid={uid}
        target={{ kind: 'edit', entry }}
        onSave={(fields) => updateEntry(uid, entry.id, fields)}
        onDelete={() => deleteWithUndo(uid, entry)}
        onRepeat={() =>
          router.push({
            pathname: '/repeat',
            params:
              entry.recurringId && recurring[entry.recurringId]?.active
                ? { id: entry.recurringId }
                : { entryId: entry.id },
          })
        }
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
