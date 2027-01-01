// Messages that ask for something instead of recording it. Shared with scripts/llm-eval: no React
// Native imports, relative imports only. The AI only says what is being asked; the app answers.
import { z } from 'zod';

import { askProviders, type ProviderConfig } from './ask';
import type { ChatMessage } from './prompt';
import { describeNow } from './prompt';
import { extractJson } from './schema';
import {
  DIRECTIONS,
  ENTRY_TYPES,
  type AttemptRecord,
  type ExtractionContext,
  type LlmFailure,
} from './types';

export const MEASURES = [
  'total',
  'count',
  'average',
  'biggest',
  'list',
  'balance',
  'budget',
] as const;

/** Which entries are meant. null = not limited by this. Dates are local "YYYY-MM-DD", both included. */
export interface EntryFilter {
  type: (typeof ENTRY_TYPES)[number] | null;
  direction: (typeof DIRECTIONS)[number] | null;
  category: string | null;
  source: string | null;
  person: string | null;
  /** Words to look for in the description. */
  text: string | null;
  from: string | null;
  to: string | null;
}

export interface Question extends EntryFilter {
  measure: (typeof MEASURES)[number];
}

export type AssistantResult =
  | { intent: 'question'; question: Question }
  /** It records money after all, or it can't be answered. */
  | { intent: 'note' | 'unknown' };

const word = z
  .string()
  .nullish()
  .transform((s) => s?.trim().toLowerCase() || null);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => !Number.isNaN(Date.parse(s)))
  .nullish()
  .transform((s) => s ?? null);

// Strict on purpose: a filter that was silently dropped would give a wrong answer.
const questionSchema = z.object({
  measure: z.enum(MEASURES),
  type: z
    .enum(ENTRY_TYPES)
    .nullish()
    .transform((v) => v ?? null),
  direction: z
    .enum(DIRECTIONS)
    .nullish()
    .transform((v) => v ?? null),
  category: word,
  source: word,
  person: word,
  text: word,
  from: day,
  to: day,
});
const replySchema = z.discriminatedUnion('intent', [
  z.object({ intent: z.literal('question'), question: questionSchema }),
  z.object({ intent: z.literal('note') }),
  z.object({ intent: z.literal('unknown') }),
]);

export function parseAssistantReply(
  raw: string,
  categories: string[],
): { ok: true; value: AssistantResult } | { ok: false; reason: string } {
  const json = extractJson(raw);
  if (json === undefined) return { ok: false, reason: 'invalid JSON' };
  const r = replySchema.safeParse(json);
  if (!r.success) return { ok: false, reason: 'invalid JSON shape' };
  if (r.data.intent !== 'question') return { ok: true, value: { intent: r.data.intent } };
  const q = r.data.question;
  // Not one of the user's categories ("petrol"): look for the word instead. The reply shows it.
  if (q.category && !categories.includes(q.category)) {
    q.text ??= q.category;
    q.category = null;
  }
  return { ok: true, value: { intent: 'question', question: q } };
}

function systemPrompt(ctx: ExtractionContext): string {
  return `The user keeps a personal money log in Pakistan (rupees) and sends short messages to it, spoken or typed.
Decide what the message asks for. Never answer it and never calculate: the app does that.
Reply with JSON only (no prose, no markdown), one of:
{"intent":"question","question":{"measure":string,"type":string|null,"direction":string|null,"category":string|null,"source":string|null,"person":string|null,"text":string|null,"from":string|null,"to":string|null}}
{"intent":"note"} when the message records money that was spent, received, lent or saved.
{"intent":"unknown"} for anything else, or a question these fields can't express (advice, comparing two periods, predictions).

Fields of a question:
- measure: total = how much; count = how many times; average = how much per day; biggest = the largest entry; list = show the entries, or when something last happened; balance = who owes whom (loans); budget = how much of the budget or limit is left.
- type: one of expense, savings, loan, committee, other; null = every type. "spent", "kharcha", "bought" = expense. Salary and other income = "other" with direction "inflow".
- direction: inflow = money that came in, outflow = money that went out; null unless the message says which.
- category: one of ${JSON.stringify(ctx.categories)}, only when the message names that category; otherwise null.
- text: a thing that is not a category, as a short English singular noun ("petrol", "milk"); otherwise null.
- source: where the money came from, e.g. ${JSON.stringify(ctx.knownSources)}; null if not said.
- person: for loans, the other person as a short lowercase English name ("ali", "brother"); null if not said.
- from, to: first and last day meant, "YYYY-MM-DD", worked out from "Now". Weeks start on Monday. null when no time is said.
- The message may be English, Urdu script, Roman Urdu or mixed ("kitna", "kab", "is mahine" = this month, "pichle hafte" = last week, "aaj" = today, "kal" = yesterday), and speech-to-text may have misheard words.`;
}

const q = (over: Partial<Question>) => ({
  intent: 'question',
  question: {
    measure: 'total',
    type: 'expense',
    direction: null,
    category: null,
    source: null,
    person: null,
    text: null,
    from: null,
    to: null,
    ...over,
  },
});

const SHOTS: [message: string, reply: object][] = [
  [
    'how much did I spend on food this month',
    q({ category: 'food', from: '2026-03-01', to: '2026-03-04' }),
  ],
  ['aaj kitna kharcha hua', q({ from: '2026-03-04', to: '2026-03-04' })],
  [
    'پچھلے مہینے پیٹرول پر کتنا خرچ ہوا',
    q({ text: 'petrol', from: '2026-02-01', to: '2026-02-28' }),
  ],
  ['how much does ali owe me', q({ measure: 'balance', type: 'loan', person: 'ali' })],
  ['when did I last buy medicine', q({ measure: 'list', text: 'medicine' })],
  ['how much budget is left', q({ measure: 'budget' })],
  [
    'what was my biggest expense last week',
    q({ measure: 'biggest', from: '2026-02-23', to: '2026-03-01' }),
  ],
  [
    'how much salary did I get this year',
    q({ type: 'other', direction: 'inflow', text: 'salary', from: '2026-01-01', to: '2026-03-04' }),
  ],
  ['how much 100 for eggs from salary', { intent: 'note' }],
  ['should I buy a new phone', { intent: 'unknown' }],
];

export function buildAssistantMessages(ctx: ExtractionContext): ChatMessage[] {
  const user = (now: string, text: string): ChatMessage => ({
    role: 'user',
    content: `Now: ${now}\nMessage: ${text}`,
  });
  return [
    { role: 'system', content: systemPrompt(ctx) },
    ...SHOTS.flatMap(([text, reply]): ChatMessage[] => [
      user('2026-03-04 Wednesday', text),
      { role: 'assistant', content: JSON.stringify(reply) },
    ]),
    user(describeNow(ctx), ctx.transcript),
  ];
}

/** What does this message ask for? */
export function askAssistant(
  ctx: ExtractionContext,
  providers: ProviderConfig[],
  fetchImpl?: typeof fetch,
): Promise<{
  attempts: AttemptRecord[];
  outcome: { kind: 'parsed'; value: AssistantResult } | LlmFailure;
}> {
  return askProviders({
    messages: buildAssistantMessages(ctx),
    providers,
    parse: (raw) => parseAssistantReply(raw, ctx.categories),
    fetchImpl,
  });
}
