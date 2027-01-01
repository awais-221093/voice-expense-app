import { StyleSheet, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import type { Due } from '@/features/repeats/plan';
import { formatPKR } from '@/lib/money';
import { formatDayHeading, parseISODate } from '@/lib/time';
import { spacing, useTheme } from '@/theme';

/** A repeating entry that is due, asked above the text box. Nothing is added without a tap. */
export function RepeatCard({
  due: { repeat, day },
  now,
  onAdd,
  onChange,
  onSkip,
}: {
  due: Due;
  now: Date;
  onAdd: () => void;
  onChange: () => void;
  onSkip: () => void;
}) {
  const c = useTheme();
  const { description, amount } = repeat.fields;
  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderTopColor: c.border }]}
      accessibilityLiveRegion="polite">
      <View style={styles.text}>
        <AppText variant="bodyStrong">
          Add {description ?? 'this'} {formatPKR(amount)}?
        </AppText>
        <AppText variant="small" muted>
          Due {formatDayHeading(parseISODate(day), now)}
        </AppText>
      </View>
      <View style={styles.actions}>
        <Button title="Add" onPress={onAdd} />
        <Button title="Change" kind="secondary" onPress={onChange} />
        <Button title="Skip" kind="ghost" onPress={onSkip} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  text: { gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
