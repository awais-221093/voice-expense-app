import assert from 'node:assert/strict';
import { test } from 'node:test';

import { entriesToCsv } from '@/features/entries/csv';

import { makeEntry, ts } from './helpers';

const rows = (csv: string) => csv.replace('\uFEFF', '').trimEnd().split('\r\n');

test('a header, then the oldest entry first', () => {
  const csv = entriesToCsv([
    makeEntry({ amount: 200, description: 'petrol', spentAt: ts(new Date(2027, 0, 2, 12)) }),
    makeEntry({ amount: 50.5, description: 'tea', spentAt: ts(new Date(2027, 0, 1, 12)) }),
  ]);
  assert.ok(csv.startsWith('\uFEFFDate,Type,Money,Amount (PKR),'));
  const [, first, second] = rows(csv);
  assert.match(first, /^2027-01-01,expense,out,50\.5,tea,/);
  assert.match(second, /^2027-01-02,expense,out,200,petrol,/);
});

test('commas, quotes and new lines stay in one cell; Urdu is kept', () => {
  const csv = entriesToCsv([makeEntry({ description: 'chai, "doodh"\nپیٹرول' })]);
  assert.ok(csv.includes('"chai, ""doodh""\nپیٹرول"'));
});

test('text that looks like a formula is not run', () => {
  for (const description of ['=1+1', '+92300', '-5', '@SUM(A1)', ' =1+1'])
    assert.ok(entriesToCsv([makeEntry({ description })]).includes(`,'${description},`));
});

test('a missing amount is an empty cell', () => {
  const [, row] = rows(entriesToCsv([makeEntry({ amount: null, description: null })]));
  assert.match(row, /,out,,,/);
});
