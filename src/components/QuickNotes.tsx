import { useRef } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Chip } from '@/components/ui';
import type { QuickNote } from '@/features/chat/frequent';
import { MIN_TOUCH, spacing } from '@/theme';

/** A second tap on the same button this soon is a slip, not a second purchase. */
const DOUBLE_TAP_MS = 1_500;

/** One-tap buttons above the text box for things logged often. */
export function QuickNotes({
  notes,
  onSend,
}: {
  notes: QuickNote[];
  onSend: (note: QuickNote) => void;
}) {
  const last = useRef({ key: '', at: 0 });

  function press(note: QuickNote) {
    const now = Date.now();
    if (last.current.key === note.key && now - last.current.at < DOUBLE_TAP_MS) return;
    last.current = { key: note.key, at: now };
    onSend(note);
  }

  if (!notes.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.row}
      contentContainerStyle={styles.content}>
      {notes.map((n) => (
        <Chip
          key={n.key}
          label={`+ ${n.label}`}
          onPress={() => press(n)}
          accessibilityLabel={`Add ${n.label}`}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // A horizontal ScrollView would otherwise take all the free height.
  row: { flexGrow: 0 },
  content: {
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
});
