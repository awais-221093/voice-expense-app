// Settings = Firestore doc users/{uid}/settings/app (synced, offline-cached) + API keys in SecureStore.
import { onSnapshot, setDoc } from '@react-native-firebase/firestore';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import {
  DEFAULT_CATEGORIES,
  DEFAULT_KNOWN_SOURCES,
  DEFAULT_MODELS,
  PROVIDER_IDS,
  type ProviderId,
} from '@/features/llm/types';
import type { Committee } from '@/features/committees/plan';
import type { Repeat } from '@/features/repeats/plan';
import { save } from '@/features/storage/save';
import { logOnFail } from '@/lib/debugLog';
import { paths } from '@/lib/firebase';

export interface AppSettings {
  knownSources: string[];
  categories: string[];
  llmProvider: ProviderId;
  llmModels: Record<ProviderId, string>;
  fallbackEnabled: boolean;
  /** Preferred STT locale, e.g. "en-US" / "ur-PK"; resolved against installed models at runtime. */
  sttLocale: string;
  allowOnlineSttFallback: boolean;
  recordingMode: 'hold' | 'tap';
  silenceTimeoutSec: number;
  /** Monthly expense budget in PKR; null = no budget (IDEAS I8). */
  monthlyBudget: number | null;
  /** Per-category monthly spending limits in PKR. */
  categoryLimits: Record<string, number>;
  /** Monthly salary in PKR; null = not set. */
  monthlySalary: number | null;
  /** YYYY-MM of the last month the user confirmed salary arrived. */
  lastSalaryConfirmedMonth: string | null;
  /** Repeating entries by id. Save them with `saveItem`. */
  recurring: Record<string, Repeat>;
  /** Committees by id. Save them with `saveItem`. */
  committees: Record<string, Committee>;
}

export const DEFAULT_SETTINGS: AppSettings = {
  knownSources: DEFAULT_KNOWN_SOURCES,
  categories: DEFAULT_CATEGORIES,
  llmProvider: 'groq',
  llmModels: { ...DEFAULT_MODELS },
  fallbackEnabled: true,
  sttLocale: 'en-US',
  allowOnlineSttFallback: false,
  recordingMode: 'hold',
  silenceTimeoutSec: 3,
  monthlyBudget: null,
  categoryLimits: {},
  monthlySalary: null,
  lastSalaryConfirmedMonth: null,
  recurring: {},
  committees: {},
};

type Keys = Record<ProviderId, string | null>;
const keyName = (p: ProviderId) => `llm_key_${p}`;

interface SettingsState {
  uid: string | null;
  settings: AppSettings;
  keys: Keys;
  /** False until SecureStore has been read, so "no key" UI never flashes on start. */
  keysLoaded: boolean;
  /** Bumped when a key or model changes; the queue re-runs failed commands once per bump. */
  llmConfigVersion: number;
  update: (patch: Partial<AppSettings>) => void;
  /** Saves one item of a map, so two phones changing different items don't undo each other. */
  saveItem: <F extends 'recurring' | 'committees'>(field: F, item: AppSettings[F][string]) => void;
  setKey: (provider: ProviderId, key: string) => Promise<void>;
}

export const useSettings = create<SettingsState>()((set, get) => ({
  uid: null,
  settings: DEFAULT_SETTINGS,
  keys: { groq: null, openrouter: null, openai: null, anthropic: null, gemini: null },
  keysLoaded: false,
  llmConfigVersion: 0,

  update: (patch) => {
    const { uid, settings, llmConfigVersion } = get();
    if (!uid) return;
    const modelsChanged =
      patch.llmModels && JSON.stringify(patch.llmModels) !== JSON.stringify(settings.llmModels);
    // Optimistic: the snapshot listener confirms it a moment later (even offline, from cache).
    set({
      settings: { ...settings, ...patch },
      llmConfigVersion: llmConfigVersion + (modelsChanged ? 1 : 0),
    });
    // mergeFields replaces each named field as a whole. `merge: true` would merge inside maps, so a
    // removed category limit would come back.
    save('save settings', () =>
      setDoc(paths.settings(uid), patch, { mergeFields: Object.keys(patch) }),
    );
  },

  saveItem: (field, item) => {
    const { uid, settings } = get();
    if (!uid) return;
    set({ settings: { ...settings, [field]: { ...settings[field], [item.id]: item } } });
    save('save settings item', () =>
      setDoc(
        paths.settings(uid),
        { [field]: { [item.id]: item } },
        { mergeFields: [`${field}.${item.id}`] },
      ),
    );
  },

  setKey: async (provider, key) => {
    const value = key.trim();
    if (value) await SecureStore.setItemAsync(keyName(provider), value);
    else await SecureStore.deleteItemAsync(keyName(provider));
    set((s) => ({
      keys: { ...s.keys, [provider]: value || null },
      llmConfigVersion: s.llmConfigVersion + 1,
    }));
  },
}));

/** Starts syncing settings for the signed-in user. Returns an unsubscribe function. */
export function startSettingsSync(uid: string): () => void {
  // Start from defaults: the store outlives a sign-out, and the last account's salary, budget and
  // lists must not show up in (or be edited into) this one.
  useSettings.setState({ uid, settings: DEFAULT_SETTINGS });

  Promise.all(
    PROVIDER_IDS.map((p) => SecureStore.getItemAsync(keyName(p))),
  ).then(
    (vals) => {
      const keys = Object.fromEntries(PROVIDER_IDS.map((p, i) => [p, vals[i]])) as Keys;
      useSettings.setState({ keys, keysLoaded: true });
    },
    logOnFail('load keys'),
  );

  return onSnapshot(
    paths.settings(uid),
    (snap) => {
      const data = snap?.data() as Partial<AppSettings> | undefined;
      if (!data) {
        // First run: write defaults so the dashboard sees the same lists. Only when the server
        // confirms the doc is missing — an empty offline cache must not overwrite real settings.
        if (snap?.metadata.fromCache) return;
        save('init settings', () =>
          setDoc(paths.settings(uid), DEFAULT_SETTINGS, { merge: true }),
        );
        return;
      }
      useSettings.setState({
        settings: {
          ...DEFAULT_SETTINGS,
          ...data,
          llmModels: { ...DEFAULT_SETTINGS.llmModels, ...data.llmModels },
        },
      });
    },
    logOnFail('settings listener'),
  );
}

/** True when no provider that would be tried has a key, so every note would fail. */
export function useNoUsableKey(): boolean {
  return useSettings((s) => {
    const { llmProvider, fallbackEnabled } = s.settings;
    if (!s.keysLoaded) return false;
    if (s.keys[llmProvider]) return false;
    if (fallbackEnabled && PROVIDER_IDS.some((p) => p !== llmProvider && s.keys[p])) return false;
    return true;
  });
}

/** Non-hook access for the processing queue. */
export const getSettingsSnapshot = () => useSettings.getState();
