import assert from 'node:assert/strict';
import { test } from 'node:test';

import { planEdit } from '@/features/chat/edit';
import { replyTo } from '@/features/chat/reply';
import { resolveNote } from '@/features/commands/resolve';
import { describeChange } from '@/features/entries/patch';
import type { Entry } from '@/features/entries/types';
import { parseAssistantReply, type Edit } from '@/features/llm/assistant';
import { DEFAULT_CATEGORIES } from '@/features/llm/types';

import { CONTEXT, NOW, aiEntry, fakeAi, makeCommand, makeEntry, ts } from './helpers';

const NOTHING = {
  amount: null,
  description: null,
  source: null,
  category: null,
  type: null,
  direction: null,
  person: null,
  date: null,
};
const ANY = {
  type: null,
  direction: null,
  category: null,
  source: null,
  person: null,
  text: null,
  from: null,
  to: null,
  amount: null,
  last: false,
};
const edit = (which: object, change: object | null): Edit => ({
  action: change ? 'change' : 'delete',
  which: { ...ANY, ...which },
  change: { ...NOTHING, ...change },
});
const at = (minutesAgo: number, over: Partial<Entry>) =>
  makeEntry({ createdAt: ts(new Date(NOW.getTime() - minutesAgo * 60_000)), ...over });

const eggs = at(1, { id: 'eggs', amount: 100, description: 'eggs' });
const petrol = at(5, { id: 'petrol', amount: 500, description: 'petrol', category: 'transport' });
const petrol2 = at(90, {
  id: 'petrol2',
  amount: 700,
  description: 'petrol',
  category: 'transport',
});
const gone = at(0, { id: 'gone', amount: 1, deleted: true });
const all = [petrol2, gone, eggs, petrol];
const ctx = { toTimestamp: ts };

test('"the last one" is the newest entry that still exists', () => {
  assert.deepEqual(planEdit(edit({}, { amount: 250 }), all, ctx), {
    kind: 'edit',
    entryId: 'eggs',
    before: { amount: 100 },
    after: { amount: 250 },
  });
});

test('"it" is the entry the app was asking about', () => {
  const reply = planEdit(edit({}, null), all, { ...ctx, target: petrol2 });
  assert.equal(reply.kind === 'edit' && reply.entryId, 'petrol2');
});

test('one match is changed, several are offered, none says so', () => {
  const one = planEdit(edit({ text: 'egg' }, null), all, ctx);
  assert.deepEqual(one, {
    kind: 'edit',
    entryId: 'eggs',
    before: { deleted: false },
    after: { deleted: true },
  });
  const several = planEdit(edit({ text: 'petrol' }, null), all, ctx);
  assert.deepEqual(several.kind === 'choose' && several.options.map((o) => o.entryId), [
    'petrol',
    'petrol2',
  ]);
  const last = planEdit(edit({ text: 'petrol', last: true }, null), all, ctx);
  assert.equal(last.kind === 'edit' && last.entryId, 'petrol');
  const exact = planEdit(edit({ text: 'petrol', amount: 700 }, null), all, ctx);
  assert.equal(exact.kind === 'edit' && exact.entryId, 'petrol2');
  const none = planEdit(edit({ text: 'shoes' }, null), all, ctx);
  assert.equal(none.kind === 'answer' && none.title, 'No matching entry found');
  const empty = planEdit(edit({}, null), [], ctx);
  assert.equal(empty.kind === 'answer' && empty.detail, 'last 60 days');
});

test('at most five choices', () => {
  const many = Array.from({ length: 8 }, (_, i) => at(i, { id: `m${i}`, description: 'milk' }));
  const reply = planEdit(edit({ text: 'milk' }, null), many, ctx);
  assert.equal(reply.kind === 'choose' && reply.options.length, 5);
});

test('only real changes are written', () => {
  const same = planEdit(edit({}, { amount: 100 }), all, ctx);
  assert.equal(same.kind === 'answer' && same.title, 'Nothing to change');
  const both = planEdit(edit({}, { amount: 100, category: 'food' }), all, ctx);
  assert.deepEqual(both.kind === 'edit' && both.after, { category: 'food' });
});

test('the type keeps the direction and person valid', () => {
  const loan = planEdit(edit({}, { type: 'loan', direction: 'inflow', person: 'ali' }), all, ctx);
  assert.deepEqual(loan.kind === 'edit' && loan.after, {
    type: 'loan',
    direction: 'inflow',
    person: 'ali',
  });
  const wasLoan = at(0, { id: 'l', type: 'loan', direction: 'inflow', person: 'ali' });
  const expense = planEdit(edit({}, { type: 'expense' }), [wasLoan], ctx);
  assert.deepEqual(expense.kind === 'edit' && expense.after, {
    type: 'expense',
    direction: 'outflow',
    person: null,
  });
});

test('a new date keeps the time of day', () => {
  const reply = planEdit(edit({}, { date: '2026-12-31' }), all, ctx);
  const date = reply.kind === 'edit' ? reply.after.spentAt!.toDate() : null;
  assert.equal(date?.getTime(), new Date(2026, 11, 31, 15, 0).getTime());
});

test('the reply shows old and new values', () => {
  assert.deepEqual(
    describeChange({ amount: 100, category: 'food' }, { amount: 250, category: 'groceries' }),
    ['Amount: ₨ 100 → ₨ 250', 'Category: food → groceries'],
  );
  const title = (before: object, after: object) =>
    replyTo(
      makeCommand({ status: 'ok', reply: { kind: 'edit', entryId: 'x', before, after } }),
      [],
      true,
      NOW,
    ).title;
  assert.equal(title({ amount: null }, { amount: 300 }), 'Amount added');
  assert.equal(title({ amount: 100 }, { amount: 300 }), 'Entry updated');
  assert.equal(title({ deleted: false }, { deleted: true }), 'Entry deleted');
});

test('the AI reply is checked before anything changes', () => {
  const parse = (edit: object) =>
    parseAssistantReply(JSON.stringify({ intent: 'edit', edit }), DEFAULT_CATEGORIES);
  const ok = parse({ action: 'change', which: { last: true }, change: { amount: 250 } });
  assert.ok(ok.ok && ok.value.intent === 'edit' && ok.value.edit.change.amount === 250);
  assert.equal(parse({ action: 'delete', which: {} }).ok, true);
  assert.equal(parse({ action: 'change', which: {}, change: {} }).ok, false);
  assert.equal(parse({ action: 'change', which: {} }).ok, false);
  assert.equal(parse({ action: 'delete all', which: {} }).ok, false);
  assert.equal(parse({ action: 'change', which: {}, change: { amount: -5 } }).ok, false);
  assert.equal(parse({ action: 'change', which: {}, change: { category: 'nope' } }).ok, false);
});

test('an edit goes through without adding an entry', async () => {
  const ai = fakeAi({
    intent: 'edit',
    edit: { action: 'change', which: {}, change: { amount: 250 } },
  });
  const { plan } = await resolveNote(makeCommand({ transcript: 'make the last one 250' }), {
    ...CONTEXT,
    loadEntries: async () => all,
    fetchImpl: ai.fetchImpl,
  });
  assert.equal(plan.entries.length, 0);
  assert.equal(plan.reply?.kind === 'edit' && plan.reply.entryId, 'eggs');
});

test('a purchase that sounds like an edit is still saved', async () => {
  const ai = fakeAi({ intent: 'note' }, { entries: [aiEntry({ description: 'car repair' })] });
  const { plan } = await resolveNote(makeCommand({ transcript: 'fix the car 5000' }), {
    ...CONTEXT,
    fetchImpl: ai.fetchImpl,
  });
  assert.equal(plan.entries[0].description, 'car repair');
});
