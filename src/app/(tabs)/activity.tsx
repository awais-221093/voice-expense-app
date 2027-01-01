import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EntryList } from '@/components/EntryList';
import { ExportHeader } from '@/components/ExportHeader';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { SkeletonRows } from '@/components/SkeletonRows';
import { AppText, Button, Chip } from '@/components/ui';
import {
  describeFilter,
  filterFromParams,
  formatPeriod,
  matchesFilter,
} from '@/features/entries/filter';
import { useEntriesBetween } from '@/features/entries/hooks';
import type { Entry } from '@/features/entries/types';
import type { EntryFilter } from '@/features/llm/assistant';
import { auth } from '@/lib/firebase';
import { formatPKR } from '@/lib/money';
import { addMonths, localISODate, parseISODate, startOfMonth } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

const FILTERS = {
  all: { label: 'All', match: () => true },
  spent: { label: 'Spent', match: (e: Entry) => e.type === 'expense' },
  in: { label: 'Money in', match: (e: Entry) => e.direction === 'inflow' },
  loan: { label: 'Loans', match: (e: Entry) => e.type === 'loan' },
  savings: { label: 'Savings', match: (e: Entry) => e.type === 'savings' },
  committee: { label: 'Committee', match: (e: Entry) => e.type === 'committee' },
  review: { label: 'Needs review', match: (e: Entry) => e.needsReview || e.amount === null },
} satisfies Record<string, { label: string; match: (e: Entry) => boolean }>;
type Filter = keyof typeof FILTERS;

const NO_FILTER = {
  type: undefined,
  direction: undefined,
  category: undefined,
  source: undefined,
  person: undefined,
  text: undefined,
  from: undefined,
  to: undefined,
};

const dayAfter = (iso: string) => {
  const d = parseISODate(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
};

export default function ActivityScreen() {
  const uid = auth.currentUser?.uid;
  return uid ? <Activity uid={uid} /> : null;
}

/**
 * Full history, one month at a time, with type filters and search. Month and category live in
 * the route params, so Insights can link straight to "food in October". An answer in the chat links
 * here with its own filter and days instead (`from`, `to`).
 */
function Activity({ uid }: { uid: string }) {
  const c = useTheme();
  const now = useNow();
  const params = useLocalSearchParams<
    { month?: string } & Partial<Record<keyof EntryFilter, string>>
  >();
  const answer = filterFromParams(params);
  const month = params.month ? new Date(Number(params.month)) : startOfMonth(now);
  const setMonth = (d: Date) => router.setParams({ month: String(d.getTime()) });
  const category = (!answer && params.category) || null;
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const { data, loading, error, refresh } = useEntriesBetween(
    uid,
    answer ? parseISODate(answer.from) : month,
    answer ? dayAfter(answer.to) : addMonths(month, 1),
  );

  const q = search.trim().toLowerCase();
  const entries = data.filter(
    (e) =>
      FILTERS[filter].match(e) &&
      (!answer || matchesFilter(e, answer)) &&
      (!category || (e.category ?? 'other') === category) &&
      (!q ||
        [e.description, e.source, e.category, e.type].some((v) => v?.toLowerCase().includes(q))),
  );
  const spent = entries.reduce((s, e) => (e.type === 'expense' && e.amount ? s + e.amount : s), 0);

  const header = (
    <View style={styles.header}>
      <ExportHeader
        uid={uid}
        entries={entries}
        period={answer ? `${answer.from}-to-${answer.to}` : localISODate(month).slice(0, 7)}
      />
      {answer ? (
        <View style={styles.answer}>
          <AppText variant="bodyStrong" style={styles.answerText}>
            {describeFilter(answer)} · {formatPeriod(answer.from, answer.to)}
          </AppText>
          <Button title="Show all" kind="ghost" onPress={() => router.setParams(NO_FILTER)} />
        </View>
      ) : (
        <MonthSwitcher month={month} onChange={setMonth} />
      )}
      <TextInput
        style={[
          styles.search,
          { backgroundColor: c.surface, color: c.text, borderColor: c.border },
        ]}
        value={search}
        onChangeText={setSearch}
        placeholder="Search description, source, category, type"
        placeholderTextColor={c.textMuted}
        autoCapitalize="none"
        returnKeyType="search"
        accessibilityLabel="Search entries"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}>
        {category && (
          <Chip
            label={`${category}  ✕`}
            selected
            onPress={() => router.setParams({ category: undefined })}
          />
        )}
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Chip
            key={f}
            label={FILTERS[f].label}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </ScrollView>
      {!loading && (
        <AppText variant="small" muted>
          {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
          {spent > 0 ? ` · spent ${formatPKR(spent)}` : ''}
        </AppText>
      )}
    </View>
  );

  const empty = loading ? (
    <SkeletonRows />
  ) : (
    <AppText muted style={styles.empty}>
      {error ?? (answer ? 'Nothing here.' : 'Nothing here for this month.')}
    </AppText>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: c.background }]}>
      <EntryList uid={uid} entries={entries} header={header} empty={empty} onRefresh={refresh} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { gap: spacing.md, paddingTop: spacing.md },
  search: {
    minHeight: MIN_TOUCH,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
  answer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  answerText: { flex: 1 },
  chips: { gap: spacing.sm },
  empty: { textAlign: 'center', padding: spacing.xxl },
});
