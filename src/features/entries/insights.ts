// Pure monthly summaries for the Insights tab. No Firebase imports — easy to test.
import { ENTRY_TYPES, type EntryType } from '@/features/llm/types';

import { startOfDay, startOfMonth } from '@/lib/time';

import type { Entry } from './types';

/** Totals count only `expense` entries (plan §6.1 DECISION). */
export function expenseTotals(entries: Entry[], now = new Date()) {
  const dayStart = startOfDay(now).getTime();
  const monthStart = startOfMonth(now).getTime();
  let today = 0;
  let month = 0;
  for (const e of entries) {
    if (e.type !== 'expense' || e.amount === null) continue;
    const t = e.spentAt.toMillis();
    if (t >= monthStart) month += e.amount;
    if (t >= dayStart) today += e.amount;
  }
  return { today, month };
}

export interface Flow {
  inflow: number;
  outflow: number;
}

export interface Share {
  label: string;
  amount: number;
  /** 0–1 of the group total. */
  share: number;
}

export interface MonthInsights {
  /** Expense total (the "spent" number used everywhere in the app). */
  spent: number;
  /** All types together, from the user's point of view. */
  total: Flow;
  byType: Record<EntryType, Flow>;
  /** Expenses only, largest first. */
  byCategory: Share[];
  bySource: Share[];
  /** Spent ÷ days elapsed in the month (or days in month for past months). */
  dailyAverage: number;
  /** Entries without an amount or flagged for review — totals may be incomplete. */
  needsReview: number;
}

export function monthInsights(entries: Entry[], monthStart: Date, now = new Date()): MonthInsights {
  const byType = Object.fromEntries(
    ENTRY_TYPES.map((t) => [t, { inflow: 0, outflow: 0 }]),
  ) as Record<EntryType, Flow>;
  const total: Flow = { inflow: 0, outflow: 0 };
  const categories = new Map<string, number>();
  const sources = new Map<string, number>();
  let spent = 0;
  let needsReview = 0;

  for (const e of entries) {
    if (e.needsReview || e.amount === null) needsReview++;
    if (e.amount === null) continue;
    // A type this version doesn't know must not crash the screen.
    (byType[e.type] ?? byType.other)[e.direction] += e.amount;
    total[e.direction] += e.amount;
    if (e.type === 'expense') {
      spent += e.amount;
      add(categories, e.category ?? 'other', e.amount);
      add(sources, e.source ?? 'not said', e.amount);
    }
  }

  return {
    spent,
    total,
    byType,
    byCategory: toShares(categories, spent),
    bySource: toShares(sources, spent),
    dailyAverage: spent / daysCounted(monthStart, now),
    needsReview,
  };
}

function add(map: Map<string, number>, key: string, amount: number) {
  map.set(key, (map.get(key) ?? 0) + amount);
}

function toShares(map: Map<string, number>, total: number): Share[] {
  return [...map.entries()]
    .map(([label, amount]) => ({ label, amount, share: total ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

function daysCounted(monthStart: Date, now: Date): number {
  const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
  const isCurrent =
    now.getFullYear() === monthStart.getFullYear() && now.getMonth() === monthStart.getMonth();
  return isCurrent ? now.getDate() : daysInMonth;
}

export interface PreviousSpend {
  spent: number;
  byCategory: Map<string, number>;
  /** True when only the same days of the month were counted (current, unfinished month). */
  sameDays: boolean;
}

/**
 * Expense spend of the month before `monthStart`. For the current month only the same days
 * (1…today) are counted, so a half month is never compared with a full one.
 */
/** Daily expense totals for the month, indexed 1..daysInMonth. */
export function dailySpending(entries: Entry[], monthStart: Date, now = new Date()): number[] {
  const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
  const isCurrent =
    now.getFullYear() === monthStart.getFullYear() && now.getMonth() === monthStart.getMonth();
  const days = isCurrent ? now.getDate() : daysInMonth;
  const result = new Array<number>(days).fill(0);
  for (const e of entries) {
    if (e.type !== 'expense' || e.amount === null) continue;
    const day = e.spentAt.toDate().getDate();
    if (day <= days) result[day - 1] += e.amount;
  }
  return result;
}

export function previousSpend(
  prevEntries: Entry[],
  monthStart: Date,
  now = new Date(),
): PreviousSpend {
  const sameDays =
    now.getFullYear() === monthStart.getFullYear() && now.getMonth() === monthStart.getMonth();
  const lastDay = sameDays ? now.getDate() : 31;
  const byCategory = new Map<string, number>();
  let spent = 0;
  for (const e of prevEntries) {
    if (e.type !== 'expense' || e.amount === null) continue;
    if (e.spentAt.toDate().getDate() > lastDay) continue;
    spent += e.amount;
    add(byCategory, e.category ?? 'other', e.amount);
  }
  return { spent, byCategory, sameDays };
}

/** Relative change (0.12 = 12 % more); null when there is nothing to compare with. */
export function relativeChange(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}

export interface LoanBalance {
  person: string;
  /** > 0: they owe you · < 0: you owe them. */
  balance: number;
}

/**
 * All-time loan balance per person, from the user's side: money out (lent, or repaid to them)
 * counts +, money in (borrowed, or repaid to you) counts −. Settled people are left out.
 */
export function loanBalances(entries: Entry[]): LoanBalance[] {
  const map = new Map<string, number>();
  for (const e of entries) {
    if (e.type !== 'loan' || e.amount === null) continue;
    add(map, e.person ?? 'not named', e.direction === 'outflow' ? e.amount : -e.amount);
  }
  return [...map.entries()]
    .map(([person, balance]) => ({ person, balance }))
    .filter((b) => Math.abs(b.balance) >= 0.01)
    .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
}
