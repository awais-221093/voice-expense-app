import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answerQuestion, looksLikeQuestion, periodOf } from '@/features/chat/answer';
import { resolveNote, type ResolveContext } from '@/features/commands/resolve';
import { filterFromParams, formatPeriod } from '@/features/entries/filter';
import type { Entry } from '@/features/entries/types';
import { parseAssistantReply, type Question } from '@/features/llm/assistant';
import { DEFAULT_CATEGORIES, DEFAULT_KNOWN_SOURCES } from '@/features/llm/types';

import { GROQ, aiEntry, fakeAi, makeCommand, makeEntry, ts } from './helpers';

/** Tuesday. */
const now = new Date(2027, 0, 12, 15, 0);
const on = (month: number, day: number, over: Partial<Entry>) =>
  makeEntry({
    spentAt: ts(new Date(month > now.getMonth() ? 2026 : 2027, month, day, 9)),
    ...over,
  });
const ask = (over: Partial<Question>): Question => ({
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
});
const entries = [
  on(0, 3, { description: 'petrol', amount: 500, category: 'transport', source: 'cash' }),
  on(0, 10, { description: 'petrol', amount: 700, category: 'transport' }),
  on(0, 11, { description: 'eggs', amount: 100 }),
  on(0, 12, { description: 'medicine', amount: null, category: 'health' }),
  on(0, 1, { description: 'monthly salary', amount: 50000, type: 'other', direction: 'inflow' }),
  on(11, 20, { description: 'petrol', amount: 900, category: 'transport' }),
  on(0, 5, { description: 'deleted', amount: 9999, deleted: true }),
];
const o = { now, monthlyBudget: 5000, categoryLimits: { transport: 1000 } };
const answer = (over: Partial<Question>, from = entries) => answerQuestion(ask(over), from, o);

test('totals say what was counted', () => {
  const a = answer({ category: 'transport' });
  assert.equal(a.title, '₨ 1,200');
  assert.equal(a.detail, 'Spending · transport · 1–12 January 2027');
  assert.deepEqual(a.lines, ['2 entries']);
  assert.deepEqual([a.filter?.from, a.filter?.to], ['2027-01-01', '2027-01-12']);
});

test('entries without an amount are mentioned, deleted ones never count', () => {
  const a = answer({});
  assert.equal(a.title, '₨ 1,300');
  assert.deepEqual(a.lines, ['3 entries', '1 entry without an amount not counted.']);
  assert.equal(answer({ text: 'medicine' }).title, 'No amounts to add up');
});

test('money in and out are kept apart when every type is meant', () => {
  assert.equal(answer({ type: null }).title, '₨ 1,300 out · ₨ 50,000 in');
  assert.equal(answer({ type: 'other', direction: 'inflow', text: 'salary' }).title, '₨ 50,000 in');
});

test('words match whole words, plural or not', () => {
  assert.equal(answer({ text: 'egg' }).title, '₨ 100');
  assert.equal(answer({ text: 'pet' }).title, 'Nothing found');
  assert.equal(answer({ text: 'pet' }).filter, null);
});

test('count, average, biggest and list', () => {
  assert.equal(answer({ measure: 'count', text: 'petrol' }).title, '2 entries');
  const avg = answer({ measure: 'average', from: '2027-01-10', to: '2027-01-11' });
  assert.equal(avg.title, '₨ 400 a day');
  assert.equal(avg.lines[0], '₨ 800 in 2 days');
  assert.equal(answer({ measure: 'biggest' }).title, '₨ 700 · petrol · 10 Jan');
  const list = answer({ measure: 'list', text: 'petrol' });
  assert.equal(list.title, '3 entries');
  assert.deepEqual(list.lines, [
    '₨ 700 · petrol · 10 Jan',
    '₨ 500 · petrol · 3 Jan',
    '₨ 900 · petrol · 20 Dec',
  ]);
});

test('loan balances', () => {
  const loan = (person: string, amount: number, direction: 'inflow' | 'outflow') =>
    makeEntry({ type: 'loan', person, amount, direction });
  const loans = [
    loan('ali', 5000, 'outflow'),
    loan('ali', 2000, 'inflow'),
    loan('sara', 100, 'inflow'),
  ];
  const balance = (person: string | null, from = loans) =>
    answer({ measure: 'balance', type: 'loan', person }, from);
  assert.equal(balance('ali').title, 'Ali owes you ₨ 3,000');
  assert.equal(balance('sara').title, 'You owe sara ₨ 100');
  assert.equal(balance('omar').title, 'Nothing open with omar');
  assert.deepEqual(balance(null).lines, ['Ali owes you ₨ 3,000', 'You owe sara ₨ 100']);
  assert.equal(balance(null, []).title, 'No open loans');
});

test('budget left, for the month or one category', () => {
  assert.equal(answer({ measure: 'budget' }).title, '₨ 3,700 left this month');
  assert.equal(
    answer({ measure: 'budget', category: 'transport' }).title,
    '₨ 200 over the limit for transport this month',
  );
  assert.equal(answer({ measure: 'budget', category: 'food' }).title, 'No limit is set for food');
});

test('periods: defaults, future and reversed dates', () => {
  const p = (over: Partial<Question>) => Object.values(periodOf(ask(over), now));
  assert.deepEqual(p({}), ['2027-01-01', '2027-01-12']);
  assert.deepEqual(p({ from: '2027-01-01', to: '2027-01-31' }), ['2027-01-01', '2027-01-12']);
  assert.deepEqual(p({ to: '2026-12-20' }), ['2026-12-01', '2026-12-20']);
  assert.deepEqual(p({ from: '2027-02-01' }), ['2027-01-12', '2027-01-12']);
  assert.deepEqual(p({ measure: 'list' }), ['2026-01-12', '2027-01-12']);
  assert.equal(p({ from: '2000-01-01' })[0], '2025-01-11');
  assert.equal(formatPeriod('2026-12-01', '2026-12-31'), 'December 2026');
  assert.equal(formatPeriod('2027-01-12', '2027-01-12'), '12 January 2027');
  assert.equal(formatPeriod('2026-12-03', '2027-01-12'), '3 Dec 2026 – 12 Jan 2027');
});

test('the AI reply is checked before it is trusted', () => {
  const parse = (question: object) =>
    parseAssistantReply(JSON.stringify({ intent: 'question', question }), DEFAULT_CATEGORIES);
  const good = parse({ measure: 'total', category: 'Petrol' });
  // Not a category: searched as a word, and the reply shows it.
  assert.ok(good.ok && good.value.intent === 'question' && good.value.question.text === 'petrol');
  assert.equal(parse({ measure: 'guess' }).ok, false);
  assert.equal(parse({ measure: 'total', type: 'food' }).ok, false);
  assert.equal(parse({ measure: 'total', from: '2027-13-45' }).ok, false);
  assert.equal(parseAssistantReply('You spent 500', DEFAULT_CATEGORIES).ok, false);
});

test('links into Activity are checked', () => {
  assert.equal(filterFromParams({ from: '2027-01-01' }), null);
  assert.equal(filterFromParams({ from: 'x', to: '2027-01-01' }), null);
  const f = filterFromParams({ from: '2027-01-01', to: '2027-01-12', type: 'nope', text: 'egg' });
  assert.deepEqual([f?.type, f?.text], [null, 'egg']);
});

const ctx = (over: Partial<ResolveContext>): ResolveContext => ({
  knownSources: DEFAULT_KNOWN_SOURCES,
  categories: DEFAULT_CATEGORIES,
  timeZone: 'Asia/Karachi',
  providers: [GROQ],
  monthlyBudget: null,
  categoryLimits: {},
  loadEntries: async () => entries,
  ...over,
});
const sent = (transcript: string) => makeCommand({ transcript, createdAt: ts(now) });
const petrolTotal = {
  intent: 'question',
  question: { measure: 'total', type: 'expense', text: 'petrol' },
};

test('questions are spotted in English, Roman Urdu and Urdu', () => {
  for (const t of ['how much on food', 'is mahine kitna kharcha hua', 'کتنا خرچ ہوا', 'petrol?'])
    assert.equal(looksLikeQuestion(t), true, t);
  for (const t of ['100 for eggs', 'kal 500 ka petrol dalwaya', 'سو روپے کے انڈے'])
    assert.equal(looksLikeQuestion(t), false, t);
});

test('a question is answered with one AI call and adds nothing', async () => {
  const ai = fakeAi(petrolTotal);
  const { plan, attempts } = await resolveNote(
    sent('how much on petrol'),
    ctx({ fetchImpl: ai.fetchImpl }),
  );
  assert.equal(plan.entries.length, 0);
  assert.equal(plan.reply?.kind === 'answer' && plan.reply.title, '₨ 1,200');
  assert.equal(attempts.length, 1);
  // The saved entries never go to the AI.
  assert.doesNotMatch(JSON.stringify(ai.requests), /monthly salary/);
});

test('a note that looks like a question is still saved', async () => {
  const ai = fakeAi({ intent: 'note' }, { entries: [aiEntry()], notes: null });
  const { plan } = await resolveNote(sent('what, 100 for eggs'), ctx({ fetchImpl: ai.fetchImpl }));
  assert.equal(plan.entries.length, 1);
});

test('a question that looks like a note is still answered', async () => {
  const ai = fakeAi({ entries: [], notes: 'a question' }, petrolTotal);
  const { plan } = await resolveNote(sent('petrol spending'), ctx({ fetchImpl: ai.fetchImpl }));
  assert.equal(plan.reply?.kind, 'answer');
});

test('a question nobody understands gets examples, not a guess', async () => {
  const ai = fakeAi({ intent: 'unknown' }, { entries: [], notes: 'no record' });
  const { plan } = await resolveNote(sent('how are you?'), ctx({ fetchImpl: ai.fetchImpl }));
  assert.equal(plan.reply?.kind, 'help');
});

test('a note without a record keeps its own reason', async () => {
  const ai = fakeAi({ entries: [], notes: 'no record' }, { intent: 'unknown' });
  const { plan } = await resolveNote(sent('hello'), ctx({ fetchImpl: ai.fetchImpl }));
  assert.equal(plan.status, 'needs_review');
  assert.equal(plan.statusReason, 'no record');
});

test('a busy AI or unreadable data means try again later', async () => {
  const busy = fakeAi(503, 503);
  const a = await resolveNote(sent('how much?'), ctx({ fetchImpl: busy.fetchImpl }));
  assert.equal(a.plan.status, 'pending');
  const ai = fakeAi(petrolTotal);
  const loadEntries = () => Promise.reject(new Error('unavailable'));
  const b = await resolveNote(sent('how much?'), ctx({ fetchImpl: ai.fetchImpl, loadEntries }));
  assert.equal(b.plan.status, 'pending');
});
