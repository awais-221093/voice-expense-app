import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveNote } from '@/features/commands/resolve';
import { DEFAULT_CATEGORIES, DEFAULT_KNOWN_SOURCES } from '@/features/llm/types';

import { GROQ, OPENAI, aiEntry, fakeAi, makeCommand } from './helpers';

const base = {
  knownSources: DEFAULT_KNOWN_SOURCES,
  categories: DEFAULT_CATEGORIES,
  timeZone: 'Asia/Karachi',
  monthlyBudget: null,
  categoryLimits: {},
  loadEntries: async () => [],
  providers: [GROQ, OPENAI],
};

test('a clear note becomes an entry', async () => {
  const { fetchImpl, requests } = fakeAi({ entries: [aiEntry()], notes: null });
  const { plan, attempts } = await resolveNote(makeCommand(), { ...base, fetchImpl });
  assert.equal(plan.status, 'ok');
  assert.equal(plan.entries[0].amount, 100);
  assert.equal(attempts.length, 1);
  // Dates are relative to when the note was made.
  assert.match(requests[0].messages.at(-1)!.content, /Now: 2027-01-01 Friday 15:00/);
});

test('a missing amount is saved but flagged', async () => {
  const { fetchImpl } = fakeAi({ entries: [aiEntry({ amount: null })], notes: null });
  const { plan } = await resolveNote(makeCommand(), { ...base, fetchImpl });
  assert.equal(plan.status, 'needs_review');
  assert.equal(plan.entries[0].reviewReason, 'amount missing');
});

test('a rejected key falls back to the next provider', async () => {
  const { fetchImpl, requests } = fakeAi(401, { entries: [aiEntry()], notes: null });
  const { plan, attempts } = await resolveNote(makeCommand(), { ...base, fetchImpl });
  assert.equal(plan.status, 'ok');
  assert.deepEqual(
    attempts.map((a) => a.provider),
    ['groq', 'openai'],
  );
  assert.match(requests[1].url, /openai\.com/);
});

test('a busy service is retried later, not failed', async () => {
  const { fetchImpl } = fakeAi(503, 503);
  const { plan } = await resolveNote(makeCommand(), { ...base, providers: [GROQ], fetchImpl });
  assert.equal(plan.status, 'pending');
  assert.ok(plan.nextRetryAt! > Date.now());
});

test('an unreadable reply is asked for once more', async () => {
  const { fetchImpl } = fakeAi('sorry', { entries: [aiEntry()], notes: null });
  const { plan, attempts } = await resolveNote(makeCommand(), { ...base, fetchImpl });
  assert.equal(plan.status, 'ok');
  assert.equal(attempts.length, 2);
});

test('no key at all fails without a network call', async () => {
  const { fetchImpl, requests } = fakeAi();
  const providers = [{ ...GROQ, apiKey: null }];
  const { plan } = await resolveNote(makeCommand(), { ...base, providers, fetchImpl });
  assert.equal(plan.status, 'failed');
  assert.equal(plan.statusReason, 'no groq API key');
  assert.equal(requests.length, 0);
});
