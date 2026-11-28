import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button } from '@/components/ui';
import { useSettings } from '@/features/settings/store';
import { formatPKR } from '@/lib/money';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

export default function SpendingLimitsScreen() {
  const c = useTheme();
  const { settings, update } = useSettings();
  const limits = settings.categoryLimits;
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  function startEdit(cat: string) {
    setEditing(cat);
    setDraft(limits[cat]?.toString() ?? '');
  }

  function saveLimit() {
    if (!editing) return;
    const val = Number(draft.replace(/,/g, ''));
    const next = { ...limits };
    if (draft.trim() === '' || !Number.isFinite(val) || val <= 0) {
      delete next[editing];
    } else {
      next[editing] = val;
    }
    update({ categoryLimits: next });
    setEditing(null);
  }

  function removeLimit(cat: string) {
    const next = { ...limits };
    delete next[cat];
    update({ categoryLimits: next });
  }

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
        <AppText variant="title">Spending Limits</AppText>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <AppText muted>
          Set monthly spending limits per category. A toast will warn you when a limit is exceeded.
        </AppText>

        {settings.categories.map((cat) => {
          const limit = limits[cat];
          const isEditing = editing === cat;

          return (
            <View key={cat} style={[styles.row, { backgroundColor: c.surface }]}>
              <View style={styles.rowText}>
                <AppText variant="bodyStrong">{cat}</AppText>
                {limit != null && !isEditing && (
                  <AppText muted>{formatPKR(limit)} / month</AppText>
                )}
                {limit == null && !isEditing && (
                  <AppText muted>No limit set</AppText>
                )}
              </View>
              {isEditing ? (
                <View style={styles.editRow}>
                  <TextInput
                    style={[styles.input, { backgroundColor: c.surfaceAlt, color: c.text }]}
                    value={draft}
                    onChangeText={setDraft}
                    keyboardType="numeric"
                    placeholder="e.g. 10000"
                    placeholderTextColor={c.textMuted}
                    autoFocus
                    onSubmitEditing={saveLimit}
                  />
                  <Button title="Save" onPress={saveLimit} />
                </View>
              ) : (
                <View style={styles.actions}>
                  <Button
                    title={limit != null ? 'Edit' : 'Set'}
                    kind="ghost"
                    onPress={() => startEdit(cat)}
                  />
                  {limit != null && (
                    <Pressable
                      onPress={() => removeLimit(cat)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${cat} limit`}
                      style={styles.removeBtn}>
                      <MaterialCommunityIcons name="close" size={20} color={c.textMuted} />
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  back: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: spacing.lg, gap: spacing.md },
  row: {
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  rowText: { gap: 2 },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: MIN_TOUCH,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  removeBtn: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
