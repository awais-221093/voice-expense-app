import assert from 'node:assert/strict';
import { test } from 'node:test';

import { frequentNotes } from '@/features/chat/frequent';
import { resolveLocally } from '@/features/commands/resolve';
import {
  activeRepeats,
  describeRepeat,
  dueNow,
  nextDue,
  planNotifications,
  type Repeat,
} from '@/features/repeats/plan';

import { isISODate } from '@/lib/time';

import { makeCommand, makeEntry } from './helpers';

const repeat = (over: Partial<Repeat> = {}): Repeat => ({
  id: 'rent',
  fields: {
    type: 'expense',
    direction: 'outflow',
    amount: 25000,
    description: 'rent',
    source: 'salary',
    category: 'bills',
  },
  every: 'month',
  start: '2027-01-05',
  handledUntil: null,
  active: true,
  ...over,
});
const on = (iso: string, hour = 12) => new Date(`${iso}T${String(hour).padStart(2, '0')}:00:00`);

test('nothing is asked before the first due day', () => {
  assert.equal(dueNow([repeat()], on('2027-01-04')), undefined);
  assert.equal(dueNow([repeat()], on('2027-01-05', 0))?.day, '2027-01-05');
});

test('the 31st falls on the last day of a short month, then returns to the 31st', () => {
  const r = repeat({ start: '2027-01-31' });
  assert.deepEqual(nextDue(r, on('2027-01-31'), 4), [
    '2027-01-31',
    '2027-02-28',
    '2027-03-31',
    '2027-04-30',
  ]);
});

test('weeks cross the new year', () => {
  const r = repeat({ every: 'week', start: '2026-12-28' });
  assert.deepEqual(nextDue(r, on('2026-12-28'), 2), ['2026-12-28', '2027-01-04']);
});

test('missed days are asked one at a time, oldest first', () => {
  const now = on('2027-02-10');
  const rent = repeat();
  const net = repeat({ id: 'net', start: '2027-01-20' });
  assert.deepEqual(
    [dueNow([net, rent], now)?.repeat.id, dueNow([net, rent], now)?.day],
    ['rent', '2027-01-05'],
  );
  const paid = { ...rent, handledUntil: '2027-01-05' };
  assert.equal(dueNow([net, paid], now)?.repeat.id, 'net');
  assert.equal(dueNow([paid], now)?.day, '2027-02-05');
  assert.equal(dueNow([{ ...rent, handledUntil: '2027-02-05' }], now), undefined);
});

test('after a long break only the last two months are asked', () => {
  const r = repeat({ every: 'week', start: '2026-01-05' });
  assert.ok(nextDue(r, on('2027-01-01'))[0] >= '2026-10-31');
});

test('stopped and broken ones are left out', () => {
  const all = {
    a: repeat(),
    b: repeat({ active: false }),
    c: repeat({ start: 'soon' }),
    d: { active: true } as Repeat,
  };
  assert.equal(activeRepeats(all).length, 1);
  assert.deepEqual(activeRepeats(undefined), []);
});

test('notifications are for the morning of future due days', () => {
  const [first, second, ...rest] = planNotifications([repeat()], on('2027-01-05', 10));
  assert.equal(rest.length, 0);
  assert.equal(first.date.getTime(), on('2027-02-05', 9).getTime());
  assert.equal(second.id, 'rent-2027-03-05');
  assert.equal(planNotifications([repeat()], on('2027-01-05', 8))[0].id, 'rent-2027-01-05');
});

test('only real days are accepted from links', () => {
  assert.equal(isISODate('2027-01-05'), true);
  for (const bad of [undefined, '', 'soon', '2027-1-5', '2027-13-01', '2027-01-05T10:00'])
    assert.equal(isISODate(bad), false);
});

test('wording', () => {
  assert.equal(describeRepeat(repeat()), 'Every month on the 5th');
  assert.equal(describeRepeat(repeat({ start: '2027-01-22' })), 'Every month on the 22nd');
  assert.equal(describeRepeat(repeat({ start: '2027-01-11' })), 'Every month on the 11th');
  assert.equal(describeRepeat(repeat({ every: 'week', start: '2027-01-04' })), 'Every Monday');
});

test('the entry is dated on the due day and points to its repeat', () => {
  const preset = { ...repeat().fields, date: '2027-01-05', recurringId: 'rent' };
  const entry = resolveLocally(makeCommand({ transcript: 'rent', preset }), null)!.entries[0];
  assert.equal(entry.spentAt, '2027-01-05');
  assert.equal(entry.recurringId, 'rent');
  assert.equal('date' in entry, false);
});

test('repeating entries do not also become quick buttons', () => {
  const entries = [1, 2, 3].map(() => makeEntry({ recurringId: 'rent' }));
  assert.equal(frequentNotes(entries).length, 0);
});
