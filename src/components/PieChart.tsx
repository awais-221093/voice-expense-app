import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AppText } from '@/components/ui';
import { MIN_TOUCH, spacing, useTheme } from '@/theme';

const SIZE = 180;
const STROKE = 28;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface Slice {
  label: string;
  share: number;
  color: string;
}

const PALETTE = [
  '#0F766E', '#2563EB', '#7C3AED', '#DB2777', '#EA580C',
  '#CA8A04', '#059669', '#4F46E5', '#BE185D', '#D97706',
];

export function PieChart({
  slices,
  onPressSlice,
}: {
  slices: Slice[];
  onPressSlice?: (label: string) => void;
}) {
  const c = useTheme();

  if (!slices.length) {
    return (
      <View style={styles.empty}>
        <AppText muted>No expense data to chart.</AppText>
      </View>
    );
  }

  const arcs = buildArcs(slices);

  return (
    <View style={styles.wrap}>
      <View style={styles.svgWrap}>
        <Svg width={SIZE} height={SIZE}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke={c.surfaceAlt}
            strokeWidth={STROKE}
          />
          {arcs.map((arc) => (
            <Circle
              key={arc.label}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke={arc.color}
              strokeWidth={STROKE}
              strokeDasharray={`${arc.dash} ${CIRCUMFERENCE - arc.dash}`}
              strokeDashoffset={arc.arcOffset}
              strokeLinecap="butt"
            />
          ))}
        </Svg>
      </View>
      <View style={styles.legend}>
        {slices.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => onPressSlice?.(s.label)}
            disabled={!onPressSlice}
            style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: s.color }]} />
            <AppText variant="small" style={styles.flex}>
              {s.label}
            </AppText>
            <AppText variant="small" muted>
              {Math.round(s.share * 100)}%
            </AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function buildArcs(slices: Slice[]) {
  const result: (Slice & { dash: number; arcOffset: number })[] = [];
  let cumulative = 0;
  for (const s of slices) {
    const dash = s.share * CIRCUMFERENCE;
    const arcOffset = -cumulative * CIRCUMFERENCE + CIRCUMFERENCE / 4;
    result.push({ ...s, dash, arcOffset });
    cumulative += s.share;
  }
  return result;
}

export function assignColors(labels: string[]): Map<string, string> {
  const map = new Map<string, string>();
  labels.forEach((l, i) => map.set(l, PALETTE[i % PALETTE.length]));
  return map;
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  svgWrap: { alignSelf: 'center' },
  empty: { alignItems: 'center', padding: spacing.lg },
  legend: { gap: spacing.xs },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.xs,
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  flex: { flex: 1 },
});
