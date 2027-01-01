import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button } from '@/components/ui';
import { activeCommittees, committeeProgress, type Committee } from '@/features/committees/plan';
import { useTypeEntries } from '@/features/entries/hooks';
import type { Entry } from '@/features/entries/types';
import { useSettings } from '@/features/settings/store';
import { auth } from '@/lib/firebase';
import { formatPKR } from '@/lib/money';
import { formatDayHeading, formatMonth, parseISODate } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

export default function CommitteesScreen() {
  const uid = auth.currentUser?.uid;
  return uid ? <Committees uid={uid} /> : null;
}

/** What is paid, what is left, and when the payout comes, for every committee. */
function Committees({ uid }: { uid: string }) {
  const c = useTheme();
  const now = useNow();
  const saved = useSettings((s) => s.settings.committees);
  const committees = activeCommittees(saved);
  const entries = useTypeEntries(uid, 'committee');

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
          Committees
        </AppText>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText muted>
          Each month the chat asks about the instalment. Saying “paid committee” counts too.
        </AppText>
        {entries.error && <AppText color={c.danger}>{entries.error}</AppText>}
        {!entries.loading &&
          committees.map((k) => (
            <CommitteeCard key={k.id} committee={k} entries={entries.data} now={now} />
          ))}
        <Button title="Add a committee" onPress={() => router.push('/committee')} />
      </ScrollView>
    </SafeAreaView>
  );
}

function CommitteeCard({
  committee: k,
  entries,
  now,
}: {
  committee: Committee;
  entries: Entry[];
  now: Date;
}) {
  const c = useTheme();
  const p = committeeProgress(k, entries, now);
  const payout = p.received
    ? `Payout received: ${formatPKR(p.received)}`
    : k.payoutMonth
      ? `Payout ${formatPKR(p.payout)} in ${formatMonth(parseISODate(`${k.payoutMonth}-01`))}`
      : `Payout ${formatPKR(p.payout)}, month not known yet`;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/committee', params: { id: k.id } })}
      accessibilityRole="button"
      accessibilityHint="Opens it to change or stop"
      style={[styles.card, { backgroundColor: c.surface }]}>
      <View style={styles.row}>
        <AppText variant="bodyStrong" style={styles.flex}>
          {k.name}
        </AppText>
        <AppText muted>{formatPKR(k.amount)} a month</AppText>
      </View>
      <View style={[styles.track, { backgroundColor: c.surfaceAlt }]}>
        <View
          style={[
            styles.fill,
            { backgroundColor: c.primary, width: `${(p.paid / k.months) * 100}%` },
          ]}
        />
      </View>
      <AppText>
        Paid {p.paid} of {k.months} · {formatPKR(p.leftToPay)} left to pay
      </AppText>
      <AppText color={p.received ? c.inflow : undefined}>{payout}</AppText>
      {p.next && (
        <AppText variant="small" muted>
          Next instalment: {formatDayHeading(parseISODate(p.next), now)}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm },
  back: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.lg, gap: spacing.md },
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  track: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 8 },
});
