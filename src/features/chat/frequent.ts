// One-tap buttons for things logged often. Pure, tested in Node.
import type { Preset } from '@/features/commands/types';
import type { Entry } from '@/features/entries/types';
import { formatPKR } from '@/lib/money';

/** How far back entries count; older habits drop off. */
export const FREQUENT_DAYS = 60;
const MIN_TIMES = 3;
const MAX_BUTTONS = 5;

export interface QuickNote {
  key: string;
  label: string;
  preset: Preset;
}

/** Same thing, same price, same source, at least three times: most used first, then newest. */
export function frequentNotes(entries: Entry[]): QuickNote[] {
  const groups = new Map<string, { times: number; newest: Entry }>();
  for (const e of entries) {
    // A loan is a promise to someone, not a habit.
    if (e.deleted || e.amount === null || !e.description || e.type === 'loan') continue;
    const key = [e.type, e.direction, e.amount, e.description.toLowerCase(), e.source].join('|');
    const g = groups.get(key);
    if (!g) groups.set(key, { times: 1, newest: e });
    else {
      g.times++;
      // The newest one has the latest category fix.
      if (e.spentAt.toMillis() > g.newest.spentAt.toMillis()) g.newest = e;
    }
  }
  return [...groups]
    .filter(([, g]) => g.times >= MIN_TIMES)
    .sort(
      ([, a], [, b]) =>
        b.times - a.times || b.newest.spentAt.toMillis() - a.newest.spentAt.toMillis(),
    )
    .slice(0, MAX_BUTTONS)
    .map(([key, { newest: e }]) => ({
      key,
      label: `${e.description} · ${formatPKR(e.amount)}`,
      preset: {
        type: e.type,
        direction: e.direction,
        amount: e.amount,
        description: e.description,
        source: e.source,
        category: e.category,
        person: null,
      },
    }));
}
