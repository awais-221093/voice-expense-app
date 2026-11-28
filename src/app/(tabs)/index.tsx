import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CommandRow } from '@/components/CommandRow';
import { EmptyHome } from '@/components/EmptyHome';
import { RecordingModal } from '@/components/RecordingModal';
import { SalaryBanner } from '@/components/SalaryBanner';
import { SkeletonRows } from '@/components/SkeletonRows';
import { EntryList } from '@/components/EntryList';
import { TotalsHeader } from '@/components/TotalsHeader';
import { AppText, Button } from '@/components/ui';
import { useOpenCommands } from '@/features/commands/hooks';
import { dismissCommand, requeueCommand } from '@/features/commands/repo';
import { expenseTotals, useMonthEntries, useRecentEntries } from '@/features/entries/hooks';
import { createSalaryEntry } from '@/features/entries/repo';
import { useAppLock } from '@/features/lock/appLock';
import { useRecorder } from '@/features/recording/RecorderProvider';
import { useNoUsableKey, useSettings } from '@/features/settings/store';
import { auth } from '@/lib/firebase';
import { formatPKR } from '@/lib/money';
import { useIsOnline } from '@/lib/network';
import { startOfMonth } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

const RECENT = 30;
/** More failed notes than this would push the entry list off screen; the rest sit behind a toggle. */
const ATTENTION_PREVIEW = 3;

export default function HomeScreen() {
  const uid = auth.currentUser?.uid;
  return uid ? <Home uid={uid} /> : null;
}

/** Today at a glance: totals, anything that needs attention, then the latest entries. */
function Home({ uid }: { uid: string }) {
  const c = useTheme();
  const online = useIsOnline();
  const now = useNow();
  const { openSheet, mode, typeNote, startHandsFree, showToast, watchingCommandId } = useRecorder();
  const inputMode = useSettings((s) => s.settings.inputMode);
  const categoryLimits = useSettings((s) => s.settings.categoryLimits);

  // Launcher shortcut → /record → here with ?record=1. Never listen behind the app lock.
  // Speech setup → "Type a note instead" → here with ?type=1.
  const { record, type } = useLocalSearchParams<{ record?: string; type?: string }>();
  const locked = useAppLock((s) => s.locked || !s.loaded);
  useEffect(() => {
    if (record !== '1' || locked) return;
    router.setParams({ record: undefined });
    startHandsFree();
  }, [record, locked, startHandsFree]);
  useEffect(() => {
    if (type !== '1' || locked) return;
    router.setParams({ type: undefined });
    typeNote();
  }, [type, locked, typeNote]);
  const noKey = useNoUsableKey();
  const budget = useSettings((s) => s.settings.monthlyBudget);
  const isTypingDefault = inputMode === 'typing';
  const [showAllOpen, setShowAllOpen] = useState(false);
  const [micModalOpen, setMicModalOpen] = useState(false);
  const monthlySalary = useSettings((s) => s.settings.monthlySalary);
  const lastSalaryConfirmed = useSettings((s) => s.settings.lastSalaryConfirmedMonth);
  const updateSettings = useSettings((s) => s.update);
  const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const showSalaryBanner = monthlySalary != null && monthlySalary > 0 && lastSalaryConfirmed !== currentYM;
  const [salaryDismissed, setSalaryDismissed] = useState(false);

  const confirmSalary = useCallback(
    (forPreviousMonth: boolean) => {
      const targetMonth = forPreviousMonth
        ? new Date(now.getFullYear(), now.getMonth() - 1, 1)
        : new Date(now.getFullYear(), now.getMonth(), 1);
      createSalaryEntry(uid, monthlySalary!, targetMonth);
      updateSettings({ lastSalaryConfirmedMonth: currentYM });
      showToast({
        key: `salary-${currentYM}`,
        title: 'Salary entry added',
        lines: [formatPKR(monthlySalary!)],
        tone: 'success',
      });
    },
    [uid, monthlySalary, now, currentYM, updateSettings, showToast],
  );

  const month = useMonthEntries(uid, startOfMonth(now));
  const recent = useRecentEntries(uid, RECENT);
  const open = useOpenCommands(uid);
  const handleRefresh = useCallback(() => {
    recent.refresh();
    month.refresh();
    open.refresh();
  }, [recent, month, open]);

  const [headerHeight, setHeaderHeight] = useState(0);
  const collapsed = useMemo(() => new Animated.Value(0), []);
  const wasCollapsed = useRef(false);
  const handleScroll = useCallback(
    (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      const y = e.nativeEvent.contentOffset.y;
      const shouldCollapse = headerHeight > 0 && y > headerHeight;
      if (shouldCollapse !== wasCollapsed.current) {
        wasCollapsed.current = shouldCollapse;
        Animated.timing(collapsed, {
          toValue: shouldCollapse ? 1 : 0,
          duration: 200,
          useNativeDriver: true,
        }).start();
      }
    },
    [headerHeight, collapsed],
  );

  // Alert once per category per month when spending crosses its limit.
  const alertedRef = useRef(new Set<string>());
  useEffect(() => {
    if (!Object.keys(categoryLimits).length) return;
    const byCategory = new Map<string, number>();
    for (const e of month.data) {
      if (e.type !== 'expense' || e.amount == null) continue;
      const cat = e.category ?? 'other';
      byCategory.set(cat, (byCategory.get(cat) ?? 0) + e.amount);
    }
    for (const [cat, limit] of Object.entries(categoryLimits)) {
      const spent = byCategory.get(cat) ?? 0;
      if (spent > limit && !alertedRef.current.has(cat)) {
        alertedRef.current.add(cat);
        showToast({
          key: `limit-${cat}`,
          title: `${cat} limit exceeded`,
          lines: [`${formatPKR(spent)} of ${formatPKR(limit)} this month`],
          tone: 'review',
        });
      }
    }
  }, [month.data, categoryLimits, showToast]);

  const totals = expenseTotals(month.data, now);
  const inflow = month.data.reduce(
    (sum, e) => (e.direction === 'inflow' && e.amount ? sum + e.amount : sum),
    0,
  );

  const salaryMonth = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(now);

  const header = (
    <View style={styles.header}>
      {showSalaryBanner && !salaryDismissed && (
        <SalaryBanner
          salary={monthlySalary!}
          currentMonth={salaryMonth}
          onConfirm={confirmSalary}
          onDismiss={() => setSalaryDismissed(true)}
        />
      )}
      <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
        <TotalsHeader
          now={now}
          today={totals.today}
          month={totals.month}
          inflow={inflow}
          online={online}
          onAltInput={isTypingDefault ? () => setMicModalOpen(true) : () => typeNote()}
          altIcon={isTypingDefault ? 'microphone' : 'keyboard-outline'}
          budget={budget}
        />
      </View>
      {noKey && (
        // Without a key every note fails; say so before the first one is spoken.
        <Pressable
          onPress={() => router.navigate('/profile')}
          accessibilityRole="button"
          accessibilityHint="Opens Profile"
          style={[styles.banner, { backgroundColor: c.surface, borderColor: c.review }]}>
          <MaterialCommunityIcons name="key-alert-outline" size={24} color={c.review} />
          <AppText style={styles.flex}>
            Add an API key in Profile so notes can be understood.
          </AppText>
          <MaterialCommunityIcons name="chevron-right" size={24} color={c.textMuted} />
        </Pressable>
      )}
      {(() => {
        const visible = open.data.filter((cmd) => cmd.id !== watchingCommandId);
        if (!visible.length) return null;
        return (
          <View style={styles.attention}>
            <AppText variant="label" muted>
              NEEDS ATTENTION
            </AppText>
            {(showAllOpen ? visible : visible.slice(0, ATTENTION_PREVIEW)).map((cmd) => (
              <CommandRow
                key={cmd.id}
                command={cmd}
                online={online}
                now={now}
                onRetry={() => requeueCommand(uid, cmd.id)}
                onFix={() => openSheet({ kind: 'manual', command: cmd })}
                onDismiss={() => dismissCommand(uid, cmd.id)}
              />
            ))}
            {visible.length > ATTENTION_PREVIEW && (
              <Button
                title={
                  showAllOpen ? 'Show less' : `Show ${visible.length - ATTENTION_PREVIEW} more`
                }
                kind="ghost"
                onPress={() => setShowAllOpen((v) => !v)}
              />
            )}
          </View>
        );
      })()}
    </View>
  );

  const empty = recent.loading ? (
    <SkeletonRows />
  ) : recent.error ? (
    <View style={styles.empty}>
      <AppText color={c.danger}>{recent.error}</AppText>
    </View>
  ) : (
    <EmptyHome mode={mode} onTryExample={typeNote} />
  );

  const footer =
    recent.data.length >= RECENT ? (
      <Button
        title="See all in Activity"
        kind="ghost"
        onPress={() => router.navigate('/activity')}
      />
    ) : undefined;

  const hasEntries = recent.data.length > 0;

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: c.background }]}>
      <EntryList
        entries={recent.data}
        header={header}
        footer={footer}
        empty={empty}
        onRefresh={handleRefresh}
        onScroll={hasEntries ? handleScroll : undefined}
        scrollEventThrottle={hasEntries ? 16 : undefined}
      />
      {hasEntries && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.compactBar,
            {
              backgroundColor: c.primary,
              opacity: collapsed,
              transform: [
                {
                  translateY: collapsed.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-40, 0],
                  }),
                },
              ],
            },
          ]}>
          <AppText variant="bodyStrong" color={c.primaryText} numberOfLines={1}>
            Today {formatPKR(totals.today)}
          </AppText>
          <View style={styles.compactDot} />
          <AppText variant="bodyStrong" color={c.primaryText} numberOfLines={1}>
            Month {formatPKR(totals.month)}
          </AppText>
        </Animated.View>
      )}
      {micModalOpen && <RecordingModal onClose={() => setMicModalOpen(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { gap: spacing.lg },
  attention: { gap: spacing.sm },
  banner: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  flex: { flex: 1 },
  empty: { alignItems: 'center', padding: spacing.xxl },
  compactBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  compactDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
});
