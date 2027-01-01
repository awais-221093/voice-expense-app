import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button } from '@/components/ui';
import { describeReason } from '@/features/commands/status';
import { useMonthEntries } from '@/features/entries/hooks';
import type { Entry } from '@/features/entries/types';
import {
  buildInsightsPrompt,
  parseInsightsResponse,
  type AiInsightsResponse,
} from '@/features/llm/insightsPrompt';
import { callChat, LlmCallError } from '@/features/llm/providers';
import { useSettings } from '@/features/settings/store';
import { auth } from '@/lib/firebase';
import { startOfMonth } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { radius, spacing, useTheme } from '@/theme';

export default function AiInsightsScreen() {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  return <Inner uid={uid} />;
}

function Inner({ uid }: { uid: string }) {
  const c = useTheme();
  const now = useNow();
  const { period } = useLocalSearchParams<{ period?: string }>();
  const isAllTime = period === 'all';
  const title = isAllTime ? 'All-time AI Insights' : 'Monthly AI Insights';

  const monthStart = startOfMonth(now);
  const month = useMonthEntries(uid, monthStart);

  const { settings, keys } = useSettings();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiInsightsResponse | null>(null);

  const analyze = async (entries: Entry[]) => {
    const provider = settings.llmProvider;
    const apiKey = keys[provider];
    if (!apiKey) {
      setError(`No API key set for ${provider}. Add one in Profile → AI Provider Settings.`);
      return;
    }

    setLoading(true);
    setError(null);

    const expenses = entries.filter((e) => !e.deleted && e.type === 'expense' && e.amount != null);
    const incomeEntries = entries.filter((e) => !e.deleted && e.direction === 'inflow' && e.amount != null);

    const byCategory = new Map<string, number>();
    for (const e of expenses) {
      const cat = e.category ?? 'other';
      byCategory.set(cat, (byCategory.get(cat) ?? 0) + (e.amount ?? 0));
    }

    const bySource = new Map<string, number>();
    for (const e of incomeEntries) {
      const src = e.source ?? 'other';
      bySource.set(src, (bySource.get(src) ?? 0) + (e.amount ?? 0));
    }

    const totalExpenses = expenses.reduce((s, e) => s + (e.amount ?? 0), 0);
    const totalIncome = incomeEntries.reduce((s, e) => s + (e.amount ?? 0), 0);

    const periodLabel = isAllTime
      ? 'all time'
      : now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

    const { system, user } = buildInsightsPrompt({
      period: periodLabel,
      totalExpenses,
      totalIncome,
      byCategory: [...byCategory.entries()].map(([label, amount]) => ({ label, amount })),
      bySource: [...bySource.entries()].map(([label, amount]) => ({ label, amount })),
      entryCount: entries.filter((e) => !e.deleted).length,
    });

    try {
      const { rawText } = await callChat({
        provider,
        apiKey,
        model: settings.llmModels[provider],
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        // Several sections plus tips; the default limit cuts the JSON off.
        maxTokens: 3000,
        timeoutMs: 30_000,
      });
      const parsed = parseInsightsResponse(rawText);
      if (parsed) setResult(parsed);
      else setError('AI returned an unexpected format. Try again.');
    } catch (e) {
      const err = e instanceof LlmCallError ? e : null;
      setError(
        err?.kind === 'fatal'
          ? describeReason(`${provider}: ${err.message}`)
          : err?.kind === 'invalid_json'
            ? 'AI returned an unexpected format. Try again.'
            : "Couldn't reach the AI service. Try again in a moment.",
      );
    } finally {
      setLoading(false);
    }
  };

  const triggered = useRef(false);
  useEffect(() => {
    if (!month.loading && month.data.length > 0 && !triggered.current) {
      triggered.current = true;
      void analyze(month.data);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month.loading]);

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: c.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.back}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={c.text} />
        </Pressable>
        <MaterialCommunityIcons name="robot-outline" size={24} color={c.primary} />
        <AppText variant="title" style={styles.flex}>
          {title}
        </AppText>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loading && (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={c.primary} />
            <AppText muted>Analyzing your spending…</AppText>
          </View>
        )}

        {error && (
          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <AppText color={c.danger}>{error}</AppText>
            <Button title="Try again" onPress={() => analyze(month.data)} />
          </View>
        )}

        {result && (
          <>
            <View style={[styles.hero, { backgroundColor: c.primary }]}>
              <AppText variant="title" color={c.primaryText}>
                {result.headline}
              </AppText>
            </View>

            {result.sections.map((section, i) => (
              <View key={i} style={[styles.card, { backgroundColor: c.surface }]}>
                <AppText variant="bodyStrong">
                  {section.emoji} {section.title}
                </AppText>
                {section.points.map((point, j) => (
                  <View key={j} style={styles.pointRow}>
                    <AppText muted>{'•'}</AppText>
                    <AppText style={styles.flex}>{point}</AppText>
                  </View>
                ))}
              </View>
            ))}

            {result.tips.length > 0 && (
              <View style={[styles.card, { backgroundColor: c.surface }]}>
                <AppText variant="bodyStrong">{'💡'} Tips</AppText>
                {result.tips.map((tip, i) => (
                  <View key={i} style={styles.pointRow}>
                    <AppText muted>{`${i + 1}.`}</AppText>
                    <AppText style={styles.flex}>{tip}</AppText>
                  </View>
                ))}
              </View>
            )}

            <Button
              title="Analyze again"
              kind="secondary"
              onPress={() => {
                setResult(null);
                analyze(month.data);
              }}
            />
          </>
        )}

        {!loading && !error && !result && month.data.length === 0 && (
          <View style={styles.center}>
            <AppText muted>No entries to analyze yet.</AppText>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl * 2, gap: spacing.lg },
  center: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.md },
  hero: { borderRadius: radius.lg, padding: spacing.xl },
  card: { borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  pointRow: { flexDirection: 'row', gap: spacing.sm },
});
