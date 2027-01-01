import assert from 'node:assert/strict';
import { test } from 'node:test';

import { weekSummaries } from '@/features/chat/week';

import { makeEntry, ts } from './helpers';

/** 2027-01-10 is a Sunday. */
const SUNDAY_EVENING = new Date(2027, 0, 10, 20, 0);
const on = (month: number, day: number, amount: number | null, over = {}) =>
  makeEntry({
    amount,
    spentAt: ts(new Date(month === 11 ? 2026 : 2027, month, day, 23, 30)),
    ...over,
  });
const entries = [
  on(0, 4, 300),
  on(0, 10, 500, { category: 'food' }),
  on(0, 10, null),
  on(0, 11, 9999),
  on(0, 5, 50000, { type: 'other', direction: 'inflow' }),
  on(0, 6, 7000, { type: 'loan' }),
  on(11, 28, 1000),
];
const from = new Date(2026, 11, 1);

test('the week appears on Sunday at 8 pm, not before', () => {
  const before = weekSummaries(entries, from, new Date(2027, 0, 10, 19, 59));
  assert.deepEqual(
    before.map((w) => w.id),
    ['week-2026-12-28'],
  );
  const [week] = weekSummaries(entries, from, SUNDAY_EVENING);
  assert.equal(week.id, 'week-2027-01-04');
  assert.equal(week.at.getTime(), SUNDAY_EVENING.getTime());
});

test('it counts Monday to Sunday and compares with the week before', () => {
  const [week] = weekSummaries(entries, from, SUNDAY_EVENING);
  assert.equal(week.title, 'Your week: ₨ 800 spent');
  assert.equal(week.detail, '4–10 January 2027');
  assert.deepEqual(week.lines, [
    'Most on food: ₨ 500',
    '20% less than the week before',
    'Money in: ₨ 50,000',
  ]);
  assert.deepEqual([week.filter.from, week.filter.to], ['2027-01-04', '2027-01-10']);
});

test('empty weeks are skipped, and nothing is compared with data that was not loaded', () => {
  const all = weekSummaries(entries, from, SUNDAY_EVENING);
  assert.equal(all.length, 2);
  assert.equal(
    all[1].lines.some((l) => l.includes('week before')),
    false,
  );
  const short = weekSummaries(entries, new Date(2027, 0, 4), SUNDAY_EVENING);
  assert.equal(short.length, 1);
  assert.equal(
    short[0].lines.some((l) => l.includes('week before')),
    false,
  );
});
