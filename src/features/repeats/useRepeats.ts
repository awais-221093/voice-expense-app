import { activeCommittees, committeeProgress, committeeRepeat } from '@/features/committees/plan';
import { useTypeEntries } from '@/features/entries/hooks';
import { useSettings } from '@/features/settings/store';

import { activeRepeats } from './plan';

/** Everything the chat may ask about, committees included, and how many of each are already paid. */
export function useRepeats(uid: string, now: Date) {
  const recurring = useSettings((s) => s.settings.recurring);
  const saved = useSettings((s) => s.settings.committees);
  const committees = activeCommittees(saved);
  const entries = useTypeEntries(committees.length ? uid : null, 'committee');
  // Until the payments are loaded, a paid instalment would look due.
  const ready = entries.loading ? [] : committees;
  return {
    repeats: [...activeRepeats(recurring), ...ready.map(committeeRepeat)],
    paid: Object.fromEntries(
      ready.map((c) => [c.id, committeeProgress(c, entries.data, now).paid]),
    ),
  };
}
