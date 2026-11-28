import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Segmented } from '@/components/ui';
import { describeReason } from '@/features/commands/status';
import { pingProvider } from '@/features/llm/ping';
import { PROVIDER_IDS, type ProviderId } from '@/features/llm/types';
import { useRecorder } from '@/features/recording/RecorderProvider';
import { useSettings } from '@/features/settings/store';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

const LABEL: Record<ProviderId, string> = {
  groq: 'Groq',
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Gemini',
};

const KEY_HELP: Record<ProviderId, { text: string; url: string }> = {
  groq: { text: 'Get a free key at console.groq.com', url: 'https://console.groq.com/keys' },
  openrouter: { text: 'Get a key at openrouter.ai', url: 'https://openrouter.ai/keys' },
  openai: { text: 'Get a key at platform.openai.com', url: 'https://platform.openai.com/api-keys' },
  anthropic: { text: 'Get a key at console.anthropic.com', url: 'https://console.anthropic.com/settings/keys' },
  gemini: { text: 'Get a key at aistudio.google.com', url: 'https://aistudio.google.com/apikey' },
};

export default function ApiKeysScreen() {
  const c = useTheme();
  const { settings, keys, update, setKey } = useSettings();
  const { showToast } = useRecorder();
  const [testing, setTesting] = useState<ProviderId | null>(null);

  const saveKey = (p: ProviderId, value: string) =>
    setKey(p, value).then(
      () =>
        value.trim()
          ? testKey(p, value.trim(), true)
          : showToast({
              key: `key-${p}-removed`,
              title: `${LABEL[p]} key removed`,
              tone: 'success',
              durationMs: 2500,
            }),
    );

  const testKey = async (p: ProviderId, key = keys[p], justSaved = false) => {
    if (!key) return;
    setTesting(p);
    const r = await pingProvider(p, key, settings.llmModels[p]);
    setTesting(null);
    showToast(
      r.ok
        ? {
            key: `test-${p}-ok`,
            title: `${LABEL[p]} ${justSaved ? 'key saved and works' : 'works'}`,
            lines: [r.model],
            tone: 'success',
          }
        : {
            key: `test-${p}-fail`,
            title: `${LABEL[p]} ${justSaved ? 'key saved, but test failed' : 'test failed'}`,
            lines: [
              r.kind === 'transient'
                ? `Couldn’t reach ${LABEL[p]} (${r.message}). Try again.`
                : describeReason(`${p}: ${r.message}`),
            ],
            tone: 'review',
          },
    );
  };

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
        <AppText variant="title">AI Provider Settings</AppText>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.section, { backgroundColor: c.surface }]}>
          <AppText variant="label" muted>PRIMARY PROVIDER</AppText>
          <Segmented
            value={settings.llmProvider}
            onChange={(llmProvider) => update({ llmProvider })}
            options={PROVIDER_IDS.map((p) => ({ value: p, label: LABEL[p] }))}
          />
          <AppText variant="small" muted>
            Notes are sent to this provider first. Others are tried as fallback if enabled.
          </AppText>
        </View>

        {PROVIDER_IDS.map((p) => (
          <ProviderCard
            key={p}
            provider={p}
            label={LABEL[p]}
            apiKey={keys[p]}
            model={settings.llmModels[p]}
            testing={testing === p}
            anyTesting={testing !== null}
            onSaveKey={(v) => saveKey(p, v)}
            onTestKey={() => testKey(p)}
            onSaveModel={(v) =>
              v.trim() && update({ llmModels: { ...settings.llmModels, [p]: v.trim() } })
            }
          />
        ))}

        <View style={[styles.section, { backgroundColor: c.surface }]}>
          <AppText variant="label" muted>FALLBACK</AppText>
          <View style={styles.toggle}>
            <AppText style={styles.flex}>
              If the primary provider fails, try others with keys
            </AppText>
            <Pressable
              onPress={() => update({ fallbackEnabled: !settings.fallbackEnabled })}
              accessibilityRole="switch"
              accessibilityState={{ checked: settings.fallbackEnabled }}>
              <MaterialCommunityIcons
                name={settings.fallbackEnabled ? 'toggle-switch' : 'toggle-switch-off'}
                size={48}
                color={settings.fallbackEnabled ? c.primary : c.textMuted}
              />
            </Pressable>
          </View>
          <AppText variant="small" muted>
            Keys are stored only on this phone.
          </AppText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function ProviderCard({
  provider,
  label,
  apiKey,
  model,
  testing,
  anyTesting,
  onSaveKey,
  onTestKey,
  onSaveModel,
}: {
  provider: ProviderId;
  label: string;
  apiKey: string | null;
  model: string;
  testing: boolean;
  anyTesting: boolean;
  onSaveKey: (v: string) => void;
  onTestKey: () => void;
  onSaveModel: (v: string) => void;
}) {
  const c = useTheme();
  const [keyDraft, setKeyDraft] = useState('');
  const [modelDraft, setModelDraft] = useState(model);
  const commitKey = () => {
    if (keyDraft.trim()) onSaveKey(keyDraft.trim());
    setKeyDraft('');
  };
  const commitModel = () => {
    if (modelDraft !== model) onSaveModel(modelDraft);
  };

  return (
    <View style={[styles.section, { backgroundColor: c.surface }]}>
      <AppText variant="bodyStrong">{label}</AppText>

      {!apiKey && (
        <Pressable
          onPress={() => void Linking.openURL(KEY_HELP[provider].url)}
          accessibilityRole="link"
          style={styles.link}>
          <AppText variant="small" color={c.primary}>
            {KEY_HELP[provider].text} ›
          </AppText>
        </Pressable>
      )}

      <TextInput
        style={[styles.input, { backgroundColor: c.surfaceAlt, color: c.text }]}
        value={keyDraft}
        onChangeText={setKeyDraft}
        onBlur={commitKey}
        onSubmitEditing={commitKey}
        placeholder={apiKey ? 'Key saved • paste to replace' : 'Paste API key'}
        placeholderTextColor={c.textMuted}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={`${label} API key`}
      />

      {apiKey && (
        <View style={styles.keyActions}>
          <Button
            title={testing ? 'Testing…' : 'Test key'}
            kind="secondary"
            disabled={anyTesting}
            onPress={onTestKey}
          />
          <Button title="Remove key" kind="ghost" onPress={() => onSaveKey('')} />
        </View>
      )}

      <TextInput
        style={[styles.input, { backgroundColor: c.surfaceAlt, color: c.text }]}
        value={modelDraft}
        onChangeText={setModelDraft}
        onBlur={commitModel}
        onSubmitEditing={commitModel}
        placeholder="Model name"
        placeholderTextColor={c.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={`${label} model`}
      />
    </View>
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
  content: { padding: spacing.lg, paddingBottom: spacing.xxl * 2, gap: spacing.lg },
  section: { padding: spacing.lg, borderRadius: radius.md, gap: spacing.md },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH },
  flex: { flex: 1 },
  input: {
    minHeight: MIN_TOUCH,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
  keyActions: { flexDirection: 'row', gap: spacing.sm },
  link: { minHeight: MIN_TOUCH, justifyContent: 'center' },
});
