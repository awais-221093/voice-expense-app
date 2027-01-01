import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button } from '@/components/ui';
import { activeRepeats, describeRepeat, nextDue } from '@/features/repeats/plan';
import { useSettings } from '@/features/settings/store';
import { formatPKR } from '@/lib/money';
import { formatDayHeading, parseISODate } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

/** Rent, internet, school fees… The chat asks about each one on its day. */
export default function RepeatsScreen() {
  const c = useTheme();
  const now = useNow();
  const recurring = useSettings((s) => s.settings.recurring);
  const repeats = activeRepeats(recurring)
    .map((repeat) => ({ repeat, next: nextDue(repeat, now)[0] }))
    .sort((a, b) => (a.next < b.next ? -1 : 1));

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.root, { backgroundColor: c.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.back}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={c.text} />
        </Pressable>
        <AppText variant="title" accessibilityRole="header">
          Repeating entries
        </AppText>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText muted>
          On the day, the chat asks before adding anything. You can also open any entry and tap
          Repeat.
        </AppText>
        {repeats.map(({ repeat, next }) => (
          <Pressable
            key={repeat.id}
            onPress={() => router.push({ pathname: '/repeat', params: { id: repeat.id } })}
            accessibilityRole="button"
            accessibilityHint="Opens it to change or stop"
            style={[styles.row, { backgroundColor: c.surface }]}>
            <View style={styles.rowText}>
              <AppText variant="bodyStrong">
                {repeat.fields.description ?? repeat.fields.type} ·{' '}
                {formatPKR(repeat.fields.amount)}
              </AppText>
              <AppText variant="small" muted>
                {describeRepeat(repeat)} · next {formatDayHeading(parseISODate(next), now)}
              </AppText>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={24} color={c.textMuted} />
          </Pressable>
        ))}
        <Button title="Add a repeating entry" onPress={() => router.push('/repeat')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm },
  back: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.lg, gap: spacing.md },
  row: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
  },
  rowText: { flex: 1, gap: spacing.xs },
});
