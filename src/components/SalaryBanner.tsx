import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';

import { AppText } from '@/components/ui';
import { formatPKR } from '@/lib/money';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

interface Props {
  salary: number;
  currentMonth: string;
  onConfirm: (forPreviousMonth: boolean) => void;
  onDismiss: () => void;
}

export function SalaryBanner({ salary, currentMonth, onConfirm, onDismiss }: Props) {
  const c = useTheme();

  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      exiting={FadeOutUp.duration(150)}
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.primary }]}>
      <View style={styles.header}>
        <MaterialCommunityIcons name="cash-check" size={22} color={c.primary} />
        <AppText variant="bodyStrong" style={styles.flex}>
          Did your salary arrive?
        </AppText>
        <Pressable
          onPress={onDismiss}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Dismiss">
          <MaterialCommunityIcons name="close" size={20} color={c.textMuted} />
        </Pressable>
      </View>
      <AppText muted>
        {formatPKR(salary)} for {currentMonth}
      </AppText>
      <View style={styles.actions}>
        <Pressable
          onPress={() => onConfirm(false)}
          style={[styles.btn, { backgroundColor: c.primary }]}
          accessibilityRole="button">
          <AppText variant="label" color={c.primaryText}>
            Yes, this month
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => onConfirm(true)}
          style={[styles.btn, { backgroundColor: c.surfaceAlt }]}
          accessibilityRole="button">
          <AppText variant="label">Last month</AppText>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  btn: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
