import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { formatPKR } from '@/lib/money';
import { radius, spacing, useTheme } from '@/theme';

const BAR_WIDTH = 20;
const BAR_GAP = 4;
const MAX_HEIGHT = 100;

export function DailyBars({ days }: { days: number[] }) {
  const c = useTheme();
  const max = Math.max(...days, 1);

  if (!days.length) {
    return (
      <View style={styles.empty}>
        <AppText muted>No daily data yet.</AppText>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chart}>
        {days.map((amount, i) => {
          const h = amount > 0 ? Math.max((amount / max) * MAX_HEIGHT, 4) : 2;
          return (
            <View key={i} style={styles.col}>
              <View style={styles.barArea}>
                <View
                  style={[
                    styles.bar,
                    {
                      height: h,
                      backgroundColor: amount > 0 ? c.primary : c.surfaceAlt,
                    },
                  ]}
                />
              </View>
              <AppText variant="small" muted style={styles.label}>
                {i + 1}
              </AppText>
            </View>
          );
        })}
      </ScrollView>
      <View style={styles.stats}>
        <AppText variant="small" muted>
          Highest: {formatPKR(max)}
        </AppText>
        <AppText variant="small" muted>
          Avg: {formatPKR(Math.round(days.reduce((s, d) => s + d, 0) / days.length))}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  chart: { alignItems: 'flex-end', gap: BAR_GAP, paddingVertical: spacing.xs },
  col: { alignItems: 'center', width: BAR_WIDTH },
  barArea: { height: MAX_HEIGHT, justifyContent: 'flex-end' },
  bar: { width: BAR_WIDTH, borderRadius: radius.sm / 2 },
  label: { fontSize: 10 },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  empty: { alignItems: 'center', padding: spacing.lg },
});
