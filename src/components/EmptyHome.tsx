import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

const EXAMPLES = [
  { text: 'add 200 for groceries from salary', icon: 'cart-outline' as const },
  { text: 'got 500 loan from ali', icon: 'hand-coin-outline' as const },
  { text: '1500 for electricity bill from jazz cash', icon: 'lightning-bolt-outline' as const },
  { text: 'saved 1000 in bank', icon: 'piggy-bank-outline' as const },
];

export function EmptyHome({
  mode,
  onTryExample,
}: {
  mode: 'hold' | 'tap';
  onTryExample: (text: string) => void;
}) {
  const c = useTheme();
  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <MaterialCommunityIcons name="microphone-outline" size={48} color={c.primary} />
        <AppText variant="title" style={styles.center}>
          Track money with your voice
        </AppText>
        <AppText muted style={styles.center}>
          {mode === 'hold' ? 'Hold' : 'Tap'} the mic in Chat and say how you spent or received money.
        </AppText>
      </View>

      <AppText variant="label" muted>
        TRY SAYING
      </AppText>
      {EXAMPLES.map((ex) => (
        <Pressable
          key={ex.text}
          onPress={() => onTryExample(ex.text)}
          accessibilityRole="button"
          accessibilityLabel={`Try example: ${ex.text}`}
          style={({ pressed }) => [
            styles.card,
            { backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 },
          ]}>
          <MaterialCommunityIcons name={ex.icon} size={22} color={c.primary} />
          <AppText style={styles.flex}>{`“${ex.text}”`}</AppText>
          <MaterialCommunityIcons name="chevron-right" size={20} color={c.textMuted} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, paddingHorizontal: spacing.xs },
  hero: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  center: { textAlign: 'center' },
  card: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  flex: { flex: 1 },
});
