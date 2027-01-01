// Entries as a CSV file that Excel and Google Sheets open correctly. Pure, tested in Node.
import { localISODate } from '@/lib/time';

import type { Entry } from './types';

const COLUMNS: [string, (e: Entry) => string | number | null | undefined][] = [
  ['Date', (e) => localISODate(e.spentAt.toDate())],
  ['Type', (e) => e.type],
  ['Money', (e) => (e.direction === 'inflow' ? 'in' : 'out')],
  ['Amount (PKR)', (e) => e.amount],
  ['Description', (e) => e.description],
  ['Category', (e) => (e.type === 'expense' ? (e.category ?? 'other') : null)],
  ['Source', (e) => e.source],
  ['Person', (e) => e.person],
];

function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  // A text that starts like a formula would be run by Excel; the quote mark makes it plain text.
  const safe = /^\s*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Oldest first. Starts with a BOM: without it Excel garbles Urdu text. */
export function entriesToCsv(entries: Entry[]): string {
  const rows = [...entries]
    .sort((a, b) => a.spentAt.toMillis() - b.spentAt.toMillis())
    .map((e) => COLUMNS.map(([, value]) => cell(value(e))).join(','));
  return `\uFEFF${[COLUMNS.map(([name]) => name).join(','), ...rows].join('\r\n')}\r\n`;
}
