import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { shareCsv } from '@/features/entries/export';
import { findEntries } from '@/features/entries/repo';
import type { Entry } from '@/features/entries/types';
import { log } from '@/lib/debugLog';
import { localISODate } from '@/lib/time';
import { showToast } from '@/lib/toast';
import { spacing } from '@/theme';

/** The Activity title with "Export": what the list shows now, or everything. */
export function ExportHeader({
  uid,
  entries,
  period,
}: {
  uid: string;
  /** What the list shows now. */
  entries: Entry[];
  /** Goes in the file name. */
  period: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function share(load: () => Promise<Entry[]>, name: string) {
    setBusy(true);
    try {
      await shareCsv(await load(), `expenses-${name}`);
      setOpen(false);
    } catch (e) {
      log.error('export failed', e);
      showToast({
        key: `export-${Date.now()}`,
        title: 'Could not export',
        lines: ['Try again in a moment.'],
      });
    }
    setBusy(false);
  }

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <AppText variant="title" style={styles.flex} accessibilityRole="header">
          Activity
        </AppText>
        <Button
          title={open ? 'Cancel' : 'Export'}
          kind="ghost"
          disabled={busy}
          onPress={() => setOpen(!open)}
        />
      </View>
      {open && (
        <View style={styles.row}>
          <Button
            title={`This list (${entries.length})`}
            kind="secondary"
            style={styles.flex}
            disabled={busy || !entries.length}
            onPress={() => share(async () => entries, period)}
          />
          <Button
            title="Everything"
            kind="secondary"
            style={styles.flex}
            disabled={busy}
            onPress={() => share(() => findEntries(uid, 'all'), `all-${localISODate(new Date())}`)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
