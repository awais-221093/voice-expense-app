import assert from 'node:assert/strict';
import { test } from 'node:test';

import { frequentNotes } from '@/features/chat/frequent';
import { isLocal, resolveLocally } from '@/features/commands/resolve';
import type { Entry } from '@/features/entries/types';

import { makeCommand, makeEntry, ts } from './helpers';

const times = (n: number, over: Partial<Entry>) =>
  Array.from({ length: n }, (_, i) =>
    makeEntry({ spentAt: ts(new Date(2026, 11, 1 + i)), ...over }),
  );

test('only habits become buttons, most used first', () => {
  const notes = frequentNotes([
    ...times(2, { description: 'shoes', amount: 5000 }),
    ...times(3, { description: 'petrol', amount: 500 }),
    ...times(5, { description: 'milk', amount: 200 }),
    ...times(4, { description: 'loan to ali', amount: 100, type: 'loan' }),
    ...times(4, { description: 'medicine', amount: null }),
    ...times(4, { description: null, amount: 50 }),
    ...times(4, { description: 'bread', amount: 50, deleted: true }),
  ]);
  assert.deepEqual(
    notes.map((n) => n.label),
    ['milk · ₨ 200', 'petrol · ₨ 500'],
  );
});

test('a different price or source is a different habit; letter case is not', () => {
  const milk = { description: 'milk', amount: 200 };
  assert.equal(frequentNotes([...times(2, milk), ...times(2, { ...milk, amount: 220 })]).length, 0);
  assert.equal(
    frequentNotes([...times(2, milk), ...times(2, { ...milk, source: 'cash' })]).length,
    0,
  );
  assert.equal(
    frequentNotes([...times(2, milk), ...times(1, { ...milk, description: 'Milk' })]).length,
    1,
  );
});

test('the newest category is used, and there are at most five buttons', () => {
  const [note] = frequentNotes([
    ...times(3, { category: 'other' }),
    makeEntry({ category: 'food', spentAt: ts(new Date(2026, 11, 20)) }),
  ]);
  assert.equal(note.preset.category, 'food');
  const many = [1, 2, 3, 4, 5, 6].flatMap((amount) => times(3, { amount }));
  assert.equal(frequentNotes(many).length, 5);
});

test('a button press is saved without the AI', () => {
  const [note] = frequentNotes(times(3, { description: 'milk', amount: 200 }));
  const cmd = makeCommand({ transcript: note.label, preset: note.preset });
  assert.equal(isLocal(cmd), true);
  const plan = resolveLocally(cmd, null)!;
  assert.equal(plan.status, 'ok');
  assert.equal(plan.entries.length, 1);
  assert.equal(plan.entries[0].amount, 200);
  assert.equal(plan.entries[0].needsReview, false);
});
