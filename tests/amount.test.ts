import assert from 'node:assert/strict';
import { test } from 'node:test';

import { amountFromEntries, amountPatch, entryToAsk, parseAmount } from '@/features/chat/amount';
import { resolveLocally, resolveNote } from '@/features/commands/resolve';
import { matchesPatch } from '@/features/entries/patch';
import { DEFAULT_CATEGORIES, DEFAULT_KNOWN_SOURCES, type ParsedEntry } from '@/features/llm/types';

import { GROQ, NOW, aiEntry, fakeAi, makeCommand, makeEntry, ts } from './helpers';

test('plain amounts are read without the AI', () => {
  const cases: [string, number][] = [
    ['300', 300],
    ['Rs 300', 300],
    ['Rs.300', 300],
    ['₨ 3,000', 3000],
    ['1,50,000', 150000],
    ['300/-', 300],
    ['300 rupees.', 300],
    ['3k', 3000],
    ['2.5k', 2500],
    ['3 hundred', 300],
    ['2 hazar', 2000],
    ['1.5 lakh', 150000],
    ['it was 300', 300],
    ['300 ka tha', 300],
    ['۳۰۰', 300],
    ['۳۰۰ روپے', 300],
    ['99.50', 99.5],
  ];
  for (const [text, want] of cases) assert.equal(parseAmount(text), want, text);
});

test('anything else is left to the AI', () => {
  for (const text of [
    '',
    '0',
    '-',
    'three hundred',
    '100 for eggs',
    '100 and 50',
    '20 dollars',
    "I don't know",
    '12:30',
    '300 400',
    'rs',
  ])
    assert.equal(parseAmount(text), null, text);
});

const medicine = makeEntry({
  amount: null,
  description: 'medicine',
  needsReview: true,
  reviewReason: 'amount missing',
});

test('filling the amount clears only that reason', () => {
  assert.deepEqual(amountPatch(medicine, 300).after, {
    amount: 300,
    needsReview: false,
    reviewReason: null,
  });
  const two = { ...medicine, reviewReason: 'amount missing; unclear date "soon"' };
  assert.deepEqual(amountPatch(two, 300).after, {
    amount: 300,
    needsReview: true,
    reviewReason: 'unclear date "soon"',
  });
  assert.equal(amountPatch(two, 300).before.reviewReason, two.reviewReason);
});

test('an answer is told apart from a new note', () => {
  const read = (over: object) => [aiEntry(over) as unknown as ParsedEntry];
  assert.equal(amountFromEntries(read({ amount: 300, description: null }), medicine), 300);
  assert.equal(
    amountFromEntries(read({ amount: 300, description: 'the medicine' }), medicine),
    300,
  );
  assert.equal(amountFromEntries(read({ amount: 100, description: 'eggs' }), medicine), null);
  assert.equal(amountFromEntries(read({ amount: null, description: null }), medicine), null);
  assert.equal(
    amountFromEntries([...read({ description: null }), ...read({ description: null })], medicine),
    null,
  );
});

test('one missing amount is asked at a time', () => {
  const note = makeCommand({ id: 'n', entryIds: ['n_0', 'n_1'] });
  const a = makeEntry({ id: 'n_0', commandId: 'n', amount: null });
  const b = makeEntry({ id: 'n_1', commandId: 'n', amount: null });
  assert.equal(entryToAsk([note], [b, a])?.id, 'n_0');
  const answer = makeCommand({
    id: 'x',
    replyTo: 'n_0',
    reply: { kind: 'edit', entryId: 'n_0', before: {}, after: {} },
  });
  assert.equal(entryToAsk([answer, note], [b, { ...a, amount: 300 }])?.id, 'n_1');
  assert.equal(
    entryToAsk(
      [answer, note],
      [
        { ...b, deleted: true },
        { ...a, amount: 1 },
      ],
    ),
    undefined,
  );
  // Still being read, or a newer note without a missing amount: nothing to ask.
  assert.equal(entryToAsk([makeCommand({ id: 'y' }), note], [a, b]), undefined);
  assert.equal(entryToAsk([], []), undefined);
});

const ctx = {
  knownSources: DEFAULT_KNOWN_SOURCES,
  categories: DEFAULT_CATEGORIES,
  timeZone: 'Asia/Karachi',
  monthlyBudget: null,
  categoryLimits: {},
  loadEntries: async () => [],
  providers: [GROQ],
};
const answer = (transcript: string) => makeCommand({ id: 'x', transcript, replyTo: medicine.id });

test('a plain answer needs no AI', () => {
  const plan = resolveLocally(answer('300'), medicine)!;
  assert.equal(plan.status, 'ok');
  assert.deepEqual(plan.entries, []);
  assert.equal(plan.reply?.kind === 'edit' && plan.reply.after.amount, 300);
  assert.equal(resolveLocally(answer('three hundred'), medicine), null);
  assert.equal(resolveLocally(makeCommand({ transcript: '300' }), null), null);
});

test('an answer to a deleted entry says so', () => {
  const plan = resolveLocally(answer('300'), { ...medicine, deleted: true })!;
  assert.equal(plan.status, 'failed');
  assert.match(plan.statusReason!, /deleted/);
});

test('an answer in words goes through the AI', async () => {
  const ai = fakeAi({ entries: [aiEntry({ amount: 300, description: null })], notes: null });
  const { plan } = await resolveNote(answer('three hundred'), {
    ...ctx,
    target: medicine,
    fetchImpl: ai.fetchImpl,
  });
  assert.equal(plan.entries.length, 0);
  assert.equal(plan.reply?.kind === 'edit' && plan.reply.after.amount, 300);
});

test('a new note sent instead of an answer is saved as a note', async () => {
  const ai = fakeAi({ entries: [aiEntry()], notes: null });
  const { plan } = await resolveNote(answer('100 for eggs'), {
    ...ctx,
    target: medicine,
    fetchImpl: ai.fetchImpl,
  });
  assert.equal(plan.entries[0].description, 'eggs');
  assert.equal(plan.reply, undefined);
});

test('Undo is offered only while the change is still in place', () => {
  const { before, after } = amountPatch(medicine, 300);
  const changed = { ...medicine, ...after };
  assert.equal(matchesPatch(changed, after), true);
  assert.equal(matchesPatch({ ...changed, amount: 250 }, after), false);
  assert.equal(matchesPatch({ ...changed, ...before }, before), true);
  // Dates are compared by time, and a field older entries lack counts as empty.
  assert.equal(matchesPatch(medicine, { spentAt: ts(new Date(NOW)) }), true);
  assert.equal(matchesPatch({ ...medicine, person: undefined }, { person: null }), true);
});
