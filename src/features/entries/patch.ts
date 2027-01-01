// Comparing an entry with a change to it. Pure, tested in Node.
import type { Entry, EntryPatch } from './types';

const plain = (v: unknown) =>
  v && typeof v === 'object' && 'toMillis' in v ? (v.toMillis as () => number)() : (v ?? null);

/** True when the entry has exactly the values in `patch` (so a change is still in place). */
export function matchesPatch(entry: Entry, patch: EntryPatch): boolean {
  return (Object.keys(patch) as (keyof EntryPatch)[]).every(
    (k) => plain(entry[k]) === plain(patch[k]),
  );
}
