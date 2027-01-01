import { MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Timestamp, getDoc } from '@react-native-firebase/firestore';
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Chip, Segmented } from '@/components/ui';
import type { Command } from '@/features/commands/types';
import type { Entry, EntryFields } from '@/features/entries/types';
import { ENTRY_TYPES, type EntryType } from '@/features/llm/types';
import type { Repeat } from '@/features/repeats/plan';
import { useSettings } from '@/features/settings/store';
import { paths } from '@/lib/firebase';
import { formatDayHeading, localISODate } from '@/lib/time';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

export type EntryTarget =
  | { kind: 'edit'; entry: Entry }
  | { kind: 'manual'; command: Command }
  /** A due repeating entry, changed before it is added. */
  | { kind: 'due'; fields: EntryFields }
  /** The repeating entry itself; `spentAt` is its next due day. */
  | { kind: 'repeat'; fields: EntryFields; every: Repeat['every'] };

const TITLE = {
  edit: 'Entry details',
  manual: 'Add manually',
  due: 'Add entry',
  repeat: 'Repeating entry',
};

interface Props {
  uid: string;
  target: EntryTarget;
  /** `every` only for a repeating entry. */
  onSave: (fields: EntryFields, every?: Repeat['every']) => void;
  onDelete?: () => void;
  onRepeat?: () => void;
  onClose: () => void;
}

const DAY_MS = 86_400_000;
const QUICK_DAYS = [
  { label: 'Today', daysAgo: 0 },
  { label: 'Yesterday', daysAgo: 1 },
];

/** Details of an entry, editable, or a new one by hand from a failed command (plan §6.4). */
export function EntryForm({ uid, target, onSave, onDelete, onRepeat, onClose }: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { knownSources, categories } = useSettings((s) => s.settings);
  const initial: EntryFields =
    target.kind === 'edit'
      ? target.entry
      : target.kind !== 'manual'
        ? target.fields
        : {
            type: 'expense',
            direction: 'outflow',
            amount: null,
            description: target.command.transcript,
            source: null,
            category: 'other',
            person: null,
            spentAt: target.command.createdAt,
          };

  const [type, setType] = useState<EntryType>(initial.type);
  const [direction, setDirection] = useState(initial.direction);
  const [amount, setAmount] = useState(initial.amount?.toString() ?? '');
  const [description, setDescription] = useState(initial.description ?? '');
  const [source, setSource] = useState(initial.source ?? '');
  const [category, setCategory] = useState(initial.category ?? 'other');
  const [person, setPerson] = useState(initial.person ?? '');
  const [spentAt, setSpentAt] = useState(initial.spentAt.toDate());
  const repeating = target.kind === 'repeat';
  const [every, setEvery] = useState<Repeat['every']>(repeating ? target.every : 'month');
  const [said, setSaid] = useState<string | null>(
    target.kind === 'manual' ? target.command.transcript : null,
  );
  // Captured once when the screen opens; render must stay pure (no Date.now() in JSX).
  const [openedAt] = useState(() => Date.now());

  /** Same clock time on the day `daysAgo` before the screen opened, but never in the future. */
  const onDay = (daysAgo: number) => {
    const d = new Date(openedAt - daysAgo * DAY_MS);
    const t = new Date(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      spentAt.getHours(),
      spentAt.getMinutes(),
    );
    return new Date(Math.min(t.getTime(), openedAt));
  };

  const [showDatePicker, setShowDatePicker] = useState(false);

  const parsedAmount = Number(amount.replace(/,/g, ''));
  const amountNeeded = repeating || target.kind === 'due';
  const amountValid =
    amount === '' ? !amountNeeded : Number.isFinite(parsedAmount) && parsedAmount > 0;

  async function showSaid() {
    if (target.kind !== 'edit' || !target.entry.commandId) return;
    try {
      const snap = await getDoc(paths.command(uid, target.entry.commandId));
      setSaid((snap.data() as Command | undefined)?.transcript ?? '(not found)');
    } catch {
      // Offline and the command isn't in the local cache.
      setSaid('(not available offline)');
    }
  }

  function save() {
    onSave(
      {
        type,
        direction: type === 'expense' ? 'outflow' : direction,
        amount: amount === '' ? null : parsedAmount,
        description: description.trim() || null,
        source: source.trim().toLowerCase() || null,
        category,
        person: type === 'loan' ? person.trim().toLowerCase() || null : null,
        spentAt: Timestamp.fromDate(spentAt),
      },
      repeating ? every : undefined,
    );
    onClose();
  }

  const input = [styles.input, { backgroundColor: c.surface, color: c.text }];

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.flex, { backgroundColor: c.background }]}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        {/* Fixed above the scroll area so Back and Save stay reachable when the keyboard is up. */}
        <View style={[styles.headerRow, { borderBottomColor: c.border }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Go back without saving"
            style={styles.close}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={c.text} />
          </Pressable>
          <AppText variant="title" style={styles.flex} accessibilityRole="header">
            {TITLE[target.kind]}
          </AppText>
          <Button
            title="Save"
            onPress={save}
            disabled={!amountValid}
            style={styles.saveBtn}
            hitSlop={6}
          />
        </View>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
          keyboardShouldPersistTaps="handled">
          <Field label="Type">
            <Segmented
              value={type}
              onChange={setType}
              options={ENTRY_TYPES.map((t) => ({ value: t, label: t }))}
            />
          </Field>

          {type !== 'expense' && (
            <Field label="Direction">
              <Segmented
                value={direction}
                onChange={setDirection}
                options={[
                  { value: 'outflow', label: 'Money out' },
                  { value: 'inflow', label: 'Money in' },
                ]}
              />
            </Field>
          )}

          <Field label="Amount (PKR)">
            <TextInput
              style={[input, !amountValid && { borderColor: c.danger, borderWidth: 1 }]}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="e.g. 100"
              placeholderTextColor={c.textMuted}
              accessibilityLabel="Amount in rupees"
            />
            {/* A red border alone doesn't say why Save is disabled. */}
            {!amountValid && (
              <AppText variant="small" color={c.danger} accessibilityLiveRegion="polite">
                {amountNeeded
                  ? 'Enter an amount above 0.'
                  : 'Enter an amount above 0, or leave it empty.'}
              </AppText>
            )}
          </Field>

          {type === 'loan' && (
            <Field label="Person">
              <TextInput
                style={input}
                value={person}
                onChangeText={setPerson}
                placeholder="who gave or got the loan, e.g. ali"
                placeholderTextColor={c.textMuted}
                autoCapitalize="none"
                accessibilityLabel="Person"
              />
            </Field>
          )}

          <Field label="Description">
            <TextInput
              style={input}
              value={description}
              onChangeText={setDescription}
              accessibilityLabel="Description"
            />
          </Field>

          <Field label="Source">
            <View style={styles.chips}>
              {knownSources.map((s) => (
                <Chip
                  key={s}
                  label={s}
                  selected={source === s}
                  onPress={() => setSource(source === s ? '' : s)}
                />
              ))}
            </View>
            <TextInput
              style={input}
              value={source}
              onChangeText={setSource}
              placeholder="or type a source"
              placeholderTextColor={c.textMuted}
              autoCapitalize="none"
              accessibilityLabel="Source"
            />
          </Field>

          <Field label="Category">
            <View style={styles.chips}>
              {categories.map((cat) => (
                <Chip
                  key={cat}
                  label={cat}
                  selected={category === cat}
                  onPress={() => setCategory(cat)}
                />
              ))}
            </View>
          </Field>

          {repeating && (
            <Field label="Repeats">
              <Segmented
                value={every}
                onChange={setEvery}
                options={[
                  { value: 'month', label: 'Every month' },
                  { value: 'week', label: 'Every week' },
                ]}
              />
            </Field>
          )}

          <Field label={repeating ? 'Next due' : 'Date'}>
            <View style={styles.dateRow}>
              <Button
                title="‹"
                kind="secondary"
                disabled={repeating && localISODate(spentAt) <= localISODate(new Date(openedAt))}
                onPress={() => setSpentAt(new Date(spentAt.getTime() - DAY_MS))}
                accessibilityHint="Previous day"
              />
              <Pressable
                onPress={() => setShowDatePicker(true)}
                accessibilityRole="button"
                accessibilityLabel="Open date picker"
                style={styles.dateTap}>
                <AppText variant="bodyStrong" style={styles.dateText}>
                  {formatDayHeading(spentAt)}
                </AppText>
                <MaterialCommunityIcons name="calendar" size={20} color={c.textMuted} />
              </Pressable>
              <Button
                title="›"
                kind="secondary"
                disabled={!repeating && spentAt.getTime() + DAY_MS > openedAt}
                onPress={() => setSpentAt(new Date(spentAt.getTime() + DAY_MS))}
                accessibilityHint="Next day"
              />
            </View>
            {showDatePicker && (
              <DateTimePicker
                value={spentAt}
                mode="date"
                maximumDate={repeating ? undefined : new Date(openedAt)}
                minimumDate={repeating ? new Date(openedAt) : undefined}
                onChange={(_e, date) => {
                  setShowDatePicker(false);
                  if (date) setSpentAt(date);
                }}
              />
            )}
            {!repeating && (
              <View style={styles.chips}>
                {QUICK_DAYS.map(({ label, daysAgo }) => (
                  <Chip
                    key={label}
                    label={label}
                    selected={
                      localISODate(spentAt) === localISODate(new Date(openedAt - daysAgo * DAY_MS))
                    }
                    onPress={() => setSpentAt(onDay(daysAgo))}
                  />
                ))}
              </View>
            )}
          </Field>

          {said !== null ? (
            <AppText muted style={styles.said}>
              “{said}”
            </AppText>
          ) : (
            target.kind === 'edit' &&
            target.entry.commandId && (
              <Button title="Show what I said" kind="ghost" onPress={showSaid} />
            )
          )}

          {onRepeat && <Button title="Repeat this entry" kind="ghost" onPress={onRepeat} />}
          {onDelete && (
            <View style={styles.actions}>
              <Button
                title={repeating ? 'Stop repeating' : 'Delete'}
                kind="danger"
                onPress={() => {
                  onDelete();
                  onClose();
                }}
              />
            </View>
          )}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  close: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  saveBtn: { minHeight: 36, paddingHorizontal: spacing.md },
  flex: { flex: 1 },
  content: { padding: spacing.xl, gap: spacing.lg },
  field: { gap: spacing.sm },
  input: {
    minHeight: MIN_TOUCH,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dateTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: MIN_TOUCH,
  },
  dateText: { textAlign: 'center' },
  said: { fontStyle: 'italic' },
  actions: { gap: spacing.md, marginTop: spacing.sm },
});
