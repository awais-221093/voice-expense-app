// Committees (BC / kameti): what is paid, what is left, and the payout. Pure, tested in Node.
import type { Entry } from '@/features/entries/types';
import { nextDue, type Repeat } from '@/features/repeats/plan';
import { addMonths, isISODate, localISODate, parseISODate } from '@/lib/time';

/** settings/app → `committees.{id}` (docs/DATA_MODEL.md). */
export interface Committee {
  id: string;
  name: string;
  /** One monthly instalment in PKR. */
  amount: number;
  /** How many instalments. The payout is all of them together. */
  months: number;
  /** Day of the first instalment, "YYYY-MM-DD". */
  start: string;
  /** Instalments paid before it was tracked here. */
  paidBefore: number;
  /** "YYYY-MM", or null while it isn't known yet (decided by draw). */
  payoutMonth: string | null;
  /** Last due day that was added or skipped. */
  handledUntil: string | null;
  /** false = not tracked any more. Kept, because entries point to it. */
  active: boolean;
}

/** The running ones. The map comes from Firestore, so broken items are left out. */
export const activeCommittees = (all: Record<string, Committee> | undefined): Committee[] =>
  Object.values(all ?? {}).filter(
    (c) => c?.active && c.name && c.amount > 0 && c.months > 0 && isISODate(c.start),
  );

/** The instalment as a repeating entry, so the chat asks about it like any other. */
export const committeeRepeat = (c: Committee): Repeat => ({
  id: c.id,
  fields: {
    type: 'committee',
    direction: 'outflow',
    amount: c.amount,
    description: `${c.name} installment`,
    source: null,
    category: 'other',
    person: null,
  },
  every: 'month',
  start: c.start,
  handledUntil: c.handledUntil,
  active: c.active,
  times: c.months,
  committeeId: c.id,
});

export interface Progress {
  paid: number;
  leftToPay: number;
  /** Next instalment day; undefined when all are paid. */
  next?: string;
  payout: number;
  received: number;
}

/** `entries` = every committee entry. Two instalments paid as one amount count as two. */
export function committeeProgress(c: Committee, entries: Entry[], now: Date): Progress {
  let out = 0;
  let received = 0;
  for (const e of entries) {
    if (e.deleted || e.type !== 'committee' || e.committeeId !== c.id || !e.amount) continue;
    if (e.direction === 'outflow') out += e.amount;
    else received += e.amount;
  }
  const paid = Math.min(c.months, c.paidBefore + Math.round(out / c.amount));
  return {
    paid,
    leftToPay: Math.max(0, (c.months - c.paidBefore) * c.amount - out),
    next: nextDue(committeeRepeat(c), now, 1, paid)[0],
    payout: c.amount * c.months,
    received,
  };
}

/** How many instalments were due before today: the usual answer to "already paid". */
export function dueBefore(start: string, months: number, now: Date): number {
  const today = localISODate(now);
  const first = parseISODate(start);
  let n = 0;
  while (n < months) {
    const month = addMonths(first, n);
    const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    month.setDate(Math.min(first.getDate(), lastDay));
    if (localISODate(month) >= today) break;
    n++;
  }
  return n;
}

const wordsOf = (s: string | null) => (s ?? '').toLowerCase().match(/[\p{L}\d]+/gu) ?? [];

/**
 * Which committee a spoken note means: the only one, else the one that is named, else the one with
 * that amount. null when it isn't clear; the reply then asks.
 */
export function committeeFor(
  e: Pick<Entry, 'type' | 'direction' | 'amount' | 'description'>,
  said: string,
  committees: Committee[],
): string | null {
  if (e.type !== 'committee') return null;
  if (committees.length === 1) return committees[0].id;
  const only = (list: Committee[]) => (list.length === 1 ? list[0].id : null);
  const words = new Set([...wordsOf(said), ...wordsOf(e.description)]);
  const ignore = ['committee', 'kameti', 'bc', 'the', 'installment'];
  const named = committees.filter((c) =>
    wordsOf(c.name).some((w) => !ignore.includes(w) && words.has(w)),
  );
  if (named.length) return only(named);
  return only(
    committees.filter(
      (c) => e.amount === (e.direction === 'outflow' ? c.amount : c.amount * c.months),
    ),
  );
}
