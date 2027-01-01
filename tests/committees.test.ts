import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveLocally, resolveNote } from '@/features/commands/resolve';
import {
  activeCommittees,
  committeeFor,
  committeeProgress,
  committeeRepeat,
  dueBefore,
  type Committee,
} from '@/features/committees/plan';
import type { Entry } from '@/features/entries/types';
import { dueNow, nextDue } from '@/features/repeats/plan';

import { CONTEXT, aiEntry, fakeAi, makeCommand, makeEntry } from './helpers';

const committee = (over: Partial<Committee> = {}): Committee => ({
  id: 'office',
  name: 'office',
  amount: 5000,
  months: 12,
  start: '2027-01-10',
  paidBefore: 0,
  payoutMonth: null,
  handledUntil: null,
  active: true,
  ...over,
});
const pay = (amount: number, over: Partial<Entry> = {}) =>
  makeEntry({ type: 'committee', amount, committeeId: 'office', ...over });
const now = new Date(2027, 2, 12, 12);

test('paid, left and next instalment', () => {
  const p = committeeProgress(committee(), [pay(5000), pay(5000)], now);
  assert.deepEqual(p, {
    paid: 2,
    leftToPay: 50000,
    next: '2027-03-10',
    payout: 60000,
    received: 0,
  });
});

test('only its own, undeleted instalments count; a double payment counts as two', () => {
  const entries = [
    pay(10000),
    pay(5000, { deleted: true }),
    pay(5000, { committeeId: 'family' }),
    pay(5000, { committeeId: undefined }),
    pay(5000, { type: 'expense' }),
    pay(60000, { direction: 'inflow' }),
  ];
  const p = committeeProgress(committee(), entries, now);
  assert.deepEqual([p.paid, p.received], [2, 60000]);
});

test('a committee that started before it was tracked', () => {
  const p = committeeProgress(committee({ start: '2026-10-10', paidBefore: 5 }), [], now);
  assert.deepEqual([p.paid, p.leftToPay, p.next], [5, 35000, '2027-03-10']);
  assert.equal(dueBefore('2026-10-10', 12, now), 6);
  assert.equal(dueBefore('2026-12-31', 12, new Date(2027, 1, 28)), 2);
  assert.equal(dueBefore('2020-01-10', 12, now), 12);
  assert.equal(dueBefore('2027-05-10', 12, now), 0);
});

test('nothing is due once every instalment is paid', () => {
  const done = committee({ paidBefore: 12 });
  assert.equal(committeeProgress(done, [], now).next, undefined);
  assert.deepEqual(nextDue(committeeRepeat(committee({ months: 2 })), now, 5), [
    '2027-01-10',
    '2027-02-10',
  ]);
});

test('an instalment told by voice is not asked again', () => {
  const r = committeeRepeat(committee());
  assert.equal(dueNow([r], now)?.day, '2027-01-10');
  assert.equal(dueNow([r], now, { office: 2 })?.day, '2027-03-10');
  assert.equal(dueNow([r], now, { office: 3 }), undefined);
});

test('a spoken instalment finds its committee', () => {
  const family = committee({ id: 'family', name: 'Family committee', amount: 2000 });
  const both = [committee(), family];
  const e = { type: 'committee', direction: 'outflow', amount: 700, description: null } as const;
  assert.equal(committeeFor(e, 'paid committee', [family]), 'family');
  assert.equal(committeeFor(e, 'paid family committee 700', both), 'family');
  assert.equal(committeeFor({ ...e, amount: 5000 }, 'paid committee', both), 'office');
  assert.equal(
    committeeFor({ ...e, direction: 'inflow', amount: 24000 }, 'got it', both),
    'family',
  );
  assert.equal(committeeFor(e, 'paid committee', both), null);
  assert.equal(committeeFor({ ...e, type: 'expense' }, 'office', both), null);
  assert.equal(committeeFor(e, 'paid committee', []), null);
});

test('the link is saved with the entry', async () => {
  const ai = fakeAi({ entries: [aiEntry({ type: 'committee', amount: 5000 })], notes: null });
  const { plan } = await resolveNote(makeCommand({ transcript: 'paid 5000 committee' }), {
    ...CONTEXT,
    committees: [committee()],
    fetchImpl: ai.fetchImpl,
  });
  assert.equal(plan.entries[0].committeeId, 'office');
  const preset = { ...committeeRepeat(committee()).fields, committeeId: 'office' };
  assert.equal(resolveLocally(makeCommand({ preset }), null)!.entries[0].committeeId, 'office');
});

test('broken items are left out', () => {
  const all = { a: committee(), b: committee({ active: false }), c: { active: true } as Committee };
  assert.equal(activeCommittees(all).length, 1);
});
