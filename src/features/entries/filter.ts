// Which entries a question is about, and how to say it. Pure, tested in Node.
import type { EntryFilter } from '@/features/llm/assistant';
import { DIRECTIONS, ENTRY_TYPES } from '@/features/llm/types';
import { localISODate, parseISODate } from '@/lib/time';

import type { Entry } from './types';

/** "Eggs" and "egg" are the same thing. */
const words = (s: string | null | undefined) =>
  ((s ?? '').toLowerCase().match(/[\p{L}\d]+/gu) ?? []).map((w) =>
    w.length > 3 ? w.replace(/s$/, '') : w,
  );
const hasAll = (text: string | null | undefined, wanted: string) => {
  const have = words(text);
  return words(wanted).every((w) => have.includes(w));
};

export function matchesFilter(e: Entry, f: EntryFilter): boolean {
  const day = localISODate(e.spentAt.toDate());
  return (
    !e.deleted &&
    (!f.type || e.type === f.type) &&
    (!f.direction || e.direction === f.direction) &&
    (!f.category || (e.category ?? 'other') === f.category) &&
    (!f.source || e.source === f.source) &&
    (!f.person || hasAll(e.person, f.person)) &&
    (!f.text || hasAll(e.description, f.text)) &&
    (!f.from || day >= f.from) &&
    (!f.to || day <= f.to)
  );
}

const TYPE_LABEL = {
  expense: 'Spending',
  savings: 'Savings',
  loan: 'Loans',
  committee: 'Committee',
  other: 'Other',
};

/** "Spending · food · from cash" */
export function describeFilter(f: EntryFilter): string {
  return [
    f.type ? TYPE_LABEL[f.type] : 'All entries',
    f.direction && f.type !== 'expense' && (f.direction === 'inflow' ? 'money in' : 'money out'),
    f.category,
    f.text && `“${f.text}”`,
    f.person && `with ${f.person}`,
    f.source && `from ${f.source}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', o);

/** "12 January 2027", "1–12 January 2027", "December 2026" or "3 Dec 2026 – 12 Jan 2027". */
export function formatPeriod(from: string, to: string): string {
  const a = parseISODate(from);
  const b = parseISODate(to);
  const monthYear = fmt(b, { month: 'long', year: 'numeric' });
  if (from === to) return `${b.getDate()} ${monthYear}`;
  if (from.slice(0, 7) === to.slice(0, 7)) {
    const lastDay = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
    const whole = a.getDate() === 1 && b.getDate() === lastDay;
    return whole ? monthYear : `${a.getDate()}–${b.getDate()} ${monthYear}`;
  }
  const short = { day: 'numeric', month: 'short', year: 'numeric' } as const;
  return `${fmt(a, short)} – ${fmt(b, short)}`;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Route params → filter. Params can come from any link, so odd values are ignored. */
export function filterFromParams(p: Partial<Record<keyof EntryFilter, string>>) {
  if (!p.from || !p.to || !ISO.test(p.from) || !ISO.test(p.to)) return null;
  return {
    type: ENTRY_TYPES.find((t) => t === p.type) ?? null,
    direction: DIRECTIONS.find((d) => d === p.direction) ?? null,
    category: p.category || null,
    source: p.source || null,
    person: p.person || null,
    text: p.text || null,
    from: p.from,
    to: p.to,
  } satisfies EntryFilter;
}
