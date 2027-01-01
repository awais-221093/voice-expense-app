import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CommandRow } from '@/components/CommandRow';
import { EmptyHome } from '@/components/EmptyHome';
import { SalaryBanner } from '@/components/SalaryBanner';
import { SkeletonRows } from '@/components/SkeletonRows';
import { EntryList } from '@/components/EntryList';
import { TotalsHeader } from '@/components/TotalsHeader';
import { AppText, Button } from '@/components/ui';
import { useOpenCommands } from '@/features/commands/hooks';
import { dismissCommand, requeueCommand } from '@/features/commands/repo';
import { useMonthEntries, useRecentEntries } from '@/features/entries/hooks';
import { expenseTotals } from '@/features/entries/insights';
import { createSalaryEntry } from '@/features/entries/repo';
import { useSettings } from '@/features/settings/store';
import { auth } from '@/lib/firebase';
import { formatPKR } from '@/lib/money';
import { useIsOnline } from '@/lib/network';
import { startOfMonth } from '@/lib/time';
import { showToast } from '@/lib/toast';
import { useNow } from '@/lib/useNow';
import { spacing, useTheme } from '@/theme';

const RECENT = 30;
/** More failed notes than this would push the entry list off screen; the rest sit behind a toggle. */
const ATTENTION_PREVIEW = 3;

export default function OverviewScreen() {
  const uid = auth.currentUser?.uid;
  return uid ? <Overview uid={uid} /> : null;
}

/** Today at a glance: totals, anything that needs attention, then the latest entries. */
function Overview({ uid }: { uid: string }) {
  const c = useTheme();
  const online = useIsOnline();
  const now = useNow();
  const mode = useSettings((s) => s.settings.recordingMode);
  const budget = useSettings((s) => s.settings.monthlyBudget);
  const [showAllOpen, setShowAllOpen] = useState(false);
  const monthlySalary = useSettings((s) => s.settings.monthlySalary);
  const lastSalaryConfirmed = useSettings((s) => s.settings.lastSalaryConfirmedMonth);
  const updateSettings = useSettings((s) => s.update);
  const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const showSalaryBanner =
    monthlySalary != null && monthlySalary > 0 && lastSalaryConfirmed !== currentYM;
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
    [uid, monthlySalary, now, currentYM, updateSettings],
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
          budget={budget}
        />
      </View>
      {open.data.length > 0 && (
        <View style={styles.attention}>
          <AppText variant="label" muted>
            NEEDS ATTENTION
          </AppText>
          {(showAllOpen ? open.data : open.data.slice(0, ATTENTION_PREVIEW)).map((cmd) => (
            <CommandRow
              key={cmd.id}
              command={cmd}
              online={online}
              now={now}
              onRetry={() => requeueCommand(uid, cmd.id)}
              onFix={() => router.push({ pathname: '/entry', params: { commandId: cmd.id } })}
              onDismiss={() => dismissCommand(uid, cmd.id)}
            />
          ))}
          {open.data.length > ATTENTION_PREVIEW && (
            <Button
              title={
                showAllOpen ? 'Show less' : `Show ${open.data.length - ATTENTION_PREVIEW} more`
              }
              kind="ghost"
              onPress={() => setShowAllOpen((v) => !v)}
            />
          )}
        </View>
      )}
    </View>
  );

  const empty = recent.loading ? (
    <SkeletonRows />
  ) : recent.error ? (
    <View style={styles.empty}>
      <AppText color={c.danger}>{recent.error}</AppText>
    </View>
  ) : (
    <EmptyHome
      mode={mode}
      onTryExample={(draft) => router.navigate({ pathname: '/', params: { type: '1', draft } })}
    />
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
        uid={uid}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { gap: spacing.lg },
  attention: { gap: spacing.sm },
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
