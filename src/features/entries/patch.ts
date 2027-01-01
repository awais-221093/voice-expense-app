// Comparing an entry with a change to it. Pure, tested in Node.
import { formatPKR } from '@/lib/money';

import type { Entry, EntryPatch } from './types';

const plain = (v: unknown) =>
  v && typeof v === 'object' && 'toMillis' in v ? (v.toMillis as () => number)() : (v ?? null);

/** True when the entry has exactly the values in `patch` (so a change is still in place). */
export function matchesPatch(entry: Entry, patch: EntryPatch): boolean {
  return (Object.keys(patch) as (keyof EntryPatch)[]).every(
    (k) => plain(entry[k]) === plain(patch[k]),
  );
}

const LABELS = {
  amount: 'Amount',
  description: 'Description',
  category: 'Category',
  source: 'Source',
  type: 'Type',
  person: 'Person',
  spentAt: 'Date',
} as const;

/** "Amount: ₨ 100 → ₨ 250", one line per changed field. */
export function describeChange(before: EntryPatch, after: EntryPatch): string[] {
  const show = (k: keyof typeof LABELS, p: EntryPatch) =>
    k === 'amount'
      ? formatPKR(p.amount ?? null)
      : k === 'spentAt'
        ? p.spentAt!.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
        : (p[k] ?? 'none');
  return (Object.keys(LABELS) as (keyof typeof LABELS)[])
    .filter((k) => k in after)
    .map((k) => `${LABELS[k]}: ${show(k, before)} → ${show(k, after)}`);
}
