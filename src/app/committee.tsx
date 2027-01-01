import { MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Chip } from '@/components/ui';
import { dueBefore, type Committee } from '@/features/committees/plan';
import { ensurePermission } from '@/features/reminder/notifications';
import { useSettings } from '@/features/settings/store';
import { formatPKR } from '@/lib/money';
import { addMonths, localISODate, parseISODate } from '@/lib/time';
import { showToast } from '@/lib/toast';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

const MAX_MONTHS = 60;

/** /committee adds one, /committee?id=… changes one. */
export default function CommitteeScreen() {
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useSettings((s) => (id ? s.settings.committees[id] : undefined));
  const save = useSettings((s) => s.saveItem);
  const [openedAt] = useState(() => new Date());

  const [name, setName] = useState(existing?.name ?? '');
  const [amountText, setAmount] = useState(existing?.amount.toString() ?? '');
  const [monthsText, setMonths] = useState(existing?.months.toString() ?? '');
  const [start, setStart] = useState(existing?.start ?? localISODate(openedAt));
  /** null = the usual answer: everything that was due before today. */
  const [paidText, setPaid] = useState<string | null>(existing?.paidBefore.toString() ?? null);
  const [payoutMonth, setPayoutMonth] = useState(existing?.payoutMonth ?? null);
  const [picking, setPicking] = useState(false);

  const amount = Number(amountText.replace(/,/g, ''));
  const months = Number(monthsText);
  const monthsValid = Number.isInteger(months) && months >= 2 && months <= MAX_MONTHS;
  const paid =
    paidText === null ? (monthsValid ? dueBefore(start, months, openedAt) : 0) : Number(paidText);
  const paidValid = Number.isInteger(paid) && paid >= 0 && (!monthsValid || paid <= months);
  const valid = !!name.trim() && amount > 0 && monthsValid && paidValid;

  const first = parseISODate(start);
  const payoutMonths = monthsValid
    ? Array.from({ length: months }, (_, i) => localISODate(addMonths(first, i)).slice(0, 7))
    : [];

  function onSave() {
    const item: Committee = {
      id: existing?.id ?? `k${Date.now().toString(36)}`,
      name: name.trim(),
      amount,
      months,
      start,
      paidBefore: paid,
      // Dropped when the committee no longer covers that month.
      payoutMonth: payoutMonth && payoutMonths.includes(payoutMonth) ? payoutMonth : null,
      // A new first day makes the old answers meaningless; the paid count still prevents repeats.
      handledUntil: existing?.start === start ? existing.handledUntil : null,
      active: true,
    };
    save('committees', item);
    void ensurePermission().catch(() => false);
    showToast({ key: `committee-${item.id}`, title: 'Committee saved', tone: 'success' });
    router.back();
  }

  function onStop() {
    if (!existing) return;
    save('committees', { ...existing, active: false });
    showToast({
      key: `stop-${existing.id}`,
      title: 'Not tracked any more',
      lines: ['Its entries stay.'],
      action: { label: 'Undo', onPress: () => save('committees', existing) },
    });
    router.back();
  }

  const input = [styles.input, { backgroundColor: c.surface, color: c.text }];

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.flex, { backgroundColor: c.background }]}>
      <SafeAreaView edges={['top', 'bottom']} style={styles.flex}>
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back without saving"
            style={styles.back}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={c.text} />
          </Pressable>
          <AppText variant="title" style={styles.flex} accessibilityRole="header">
            Committee
          </AppText>
          <Button title="Save" onPress={onSave} disabled={!valid} />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Field label="Name">
            <TextInput
              style={input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. office"
              placeholderTextColor={c.textMuted}
              accessibilityLabel="Name"
            />
          </Field>
          <Field label="Monthly instalment (PKR)">
            <TextInput
              style={input}
              value={amountText}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="e.g. 5000"
              placeholderTextColor={c.textMuted}
              accessibilityLabel="Monthly instalment in rupees"
            />
          </Field>
          <Field label="Number of months">
            <TextInput
              style={input}
              value={monthsText}
              onChangeText={setMonths}
              keyboardType="number-pad"
              placeholder="e.g. 12"
              placeholderTextColor={c.textMuted}
              accessibilityLabel="Number of months"
            />
            {monthsText !== '' && !monthsValid && (
              <AppText variant="small" color={c.danger} accessibilityLiveRegion="polite">
                Enter a number from 2 to {MAX_MONTHS}.
              </AppText>
            )}
            {monthsValid && amount > 0 && (
              <AppText variant="small" muted>
                Payout: {formatPKR(amount * months)}
              </AppText>
            )}
          </Field>
          <Field label="First instalment">
            <Button
              title={first.toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              kind="secondary"
              onPress={() => setPicking(true)}
              accessibilityHint="Opens the date picker"
            />
            {picking && (
              <DateTimePicker
                value={first}
                mode="date"
                onChange={(_e, date) => {
                  setPicking(false);
                  if (date) setStart(localISODate(date));
                }}
              />
            )}
          </Field>
          <Field label="Instalments already paid">
            <TextInput
              style={input}
              value={paidText ?? String(paid)}
              onChangeText={setPaid}
              keyboardType="number-pad"
              accessibilityLabel="Instalments already paid"
            />
            <AppText variant="small" color={paidValid ? c.textMuted : c.danger}>
              {paidValid
                ? 'Only those not in this app yet.'
                : 'Enter a number up to the number of months.'}
            </AppText>
          </Field>
          <Field label="Your payout month">
            <View style={styles.chips}>
              <Chip
                label="Not known yet"
                selected={payoutMonth === null}
                onPress={() => setPayoutMonth(null)}
              />
              {payoutMonths.map((m) => (
                <Chip
                  key={m}
                  label={parseISODate(`${m}-01`).toLocaleDateString('en-GB', {
                    month: 'short',
                    year: 'numeric',
                  })}
                  selected={payoutMonth === m}
                  onPress={() => setPayoutMonth(m)}
                />
              ))}
            </View>
          </Field>
          {existing && <Button title="Stop tracking" kind="danger" onPress={onStop} />}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="label" muted>
        {label.toUpperCase()}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.xl, gap: spacing.lg },
  field: { gap: spacing.sm },
  input: {
    minHeight: MIN_TOUCH,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
