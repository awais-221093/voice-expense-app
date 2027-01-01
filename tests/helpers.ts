import type { Timestamp } from '@react-native-firebase/firestore';

import type { Command } from '@/features/commands/types';
import type { Entry } from '@/features/entries/types';
import type { ResolveContext } from '@/features/commands/resolve';
import type { ProviderConfig } from '@/features/llm/ask';
import { DEFAULT_CATEGORIES, DEFAULT_KNOWN_SOURCES } from '@/features/llm/types';

/** Friday, 1 January 2027, 3:00 pm local time. */
export const NOW = new Date(2027, 0, 1, 15, 0);

/** The two methods the app's pure code uses. */
export const ts = (d: Date) =>
  ({ toDate: () => d, toMillis: () => d.getTime() }) as unknown as Timestamp;

export const makeCommand = (over: Partial<Command> = {}): Command => ({
  id: 'c1',
  transcript: '100 for eggs',
  llmAttempts: [],
  status: 'pending',
  statusReason: null,
  attemptCount: 0,
  nextRetryAt: null,
  entryIds: [],
  createdAt: ts(NOW),
  syncedAt: null,
  updatedAt: ts(NOW),
  dismissedAt: null,
  meta: { sttEngine: 'typed', locale: 'en-US', recordingMode: 'typed', appVersion: 'test' },
  ...over,
});

export const makeEntry = (over: Partial<Entry> = {}): Entry => ({
  id: 'c1_0',
  commandId: 'c1',
  type: 'expense',
  direction: 'outflow',
  amount: 100,
  currency: 'PKR',
  description: 'eggs',
  source: 'salary',
  category: 'groceries',
  person: null,
  spentAt: ts(NOW),
  needsReview: false,
  reviewReason: null,
  confidence: 0.95,
  edited: false,
  editedAt: null,
  original: null,
  deleted: false,
  createdAt: ts(NOW),
  updatedAt: ts(NOW),
  ...over,
});

export const GROQ: ProviderConfig = { id: 'groq', apiKey: 'test', model: 'm' };
export const OPENAI: ProviderConfig = { id: 'openai', apiKey: 'test', model: 'm' };

/** A fetch that answers each call with the next item: an object = the AI's JSON, a number = an HTTP error. */
export function fakeAi(...replies: (object | string | number)[]) {
  const requests: { url: string; messages: { role: string; content: string }[] }[] = [];
  const fetchImpl = (async (url: string, init: { body: string }) => {
    requests.push({ url, messages: JSON.parse(init.body).messages });
    const r = replies.shift();
    if (r === undefined) throw new Error('unexpected AI call');
    if (typeof r === 'number') return new Response('{}', { status: r });
    const content = typeof r === 'string' ? r : JSON.stringify(r);
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return { fetchImpl, requests };
}

export const aiEntry = (over: object = {}) => ({
  type: 'expense',
  direction: 'outflow',
  amount: 100,
  description: 'eggs',
  source: 'salary',
  category: 'groceries',
  person: null,
  spent_at: null,
  confidence: 0.95,
  ...over,
});

/** What the queue passes to `resolveNote`, with one provider and no data. */
export const CONTEXT: ResolveContext = {
  knownSources: DEFAULT_KNOWN_SOURCES,
  categories: DEFAULT_CATEGORIES,
  timeZone: 'Asia/Karachi',
  providers: [GROQ],
  monthlyBudget: null,
  categoryLimits: {},
  toTimestamp: ts,
  committees: [],
  loadEntries: async () => [],
};
