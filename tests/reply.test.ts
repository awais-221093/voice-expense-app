import assert from 'node:assert/strict';
import { test } from 'node:test';

import { replyTo, totalsLine } from '@/features/chat/reply';

import { NOW, makeCommand, makeEntry, ts } from './helpers';

const saved = { status: 'ok' as const, entryIds: ['c1_0'] };

test('pending notes say what they wait for', () => {
  assert.equal(replyTo(makeCommand(), [], true, NOW).title, 'Understanding…');
  assert.equal(replyTo(makeCommand(), [], false, NOW).title, 'Saved — will process when online');
  const later = makeCommand({
    attemptCount: 1,
    statusReason: 'groq: HTTP 429',
    nextRetryAt: ts(new Date(NOW.getTime() + 120_000)),
  });
  const reply = replyTo(later, [], true, NOW);
  assert.equal(reply.title, 'Retrying in 2 min');
  assert.doesNotMatch(reply.detail!, /429/);
});

test('saved, flagged and deleted entries', () => {
  assert.equal(
    replyTo(makeCommand(saved), [makeEntry()], true, NOW).title,
    'Record added successfully',
  );
  const two = [makeEntry(), makeEntry({ id: 'c1_1' })];
  assert.equal(
    replyTo(makeCommand({ ...saved, entryIds: ['c1_0', 'c1_1'] }), two, true, NOW).title,
    '2 records added successfully',
  );
  const flagged = makeEntry({ needsReview: true, reviewReason: 'unclear date' });
  const review = replyTo(makeCommand(saved), [flagged], true, NOW);
  assert.deepEqual([review.state, review.detail], ['review', 'unclear date']);
  assert.equal(
    replyTo(makeCommand(saved), [makeEntry({ deleted: true })], true, NOW).title,
    'Record deleted',
  );
});

test('failures give a reason and where to fix it', () => {
  const noKey = makeCommand({ status: 'failed', statusReason: 'no groq API key' });
  const reply = replyTo(noKey, [], true, NOW);
  assert.equal(reply.detail, 'Add your Groq API key in Profile.');
  assert.equal(reply.setupProblem, true);
  const nothing = makeCommand({ status: 'needs_review', statusReason: 'no entries found' });
  assert.equal(replyTo(nothing, [], true, NOW).setupProblem, false);
});

test('totals under the newest expense', () => {
  const entries = [
    makeEntry({ amount: 350 }),
    makeEntry({ amount: 500 }),
    makeEntry({ amount: null }),
    makeEntry({ type: 'loan', amount: 9000 }),
  ];
  assert.equal(totalsLine(entries, null, NOW), 'Today ₨ 850 · This month ₨ 850');
  assert.equal(totalsLine(entries, 5050, NOW), 'Today ₨ 850 · ₨ 4,200 left this month');
  assert.equal(totalsLine(entries, 800, NOW), 'Today ₨ 850 · ₨ 50 over budget this month');
  const earlier = makeEntry({ amount: 100, spentAt: ts(new Date(2027, 0, 10)) });
  assert.match(totalsLine([earlier], null, new Date(2027, 0, 12)), /^Today ₨ 0 · This month ₨ 100/);
});
