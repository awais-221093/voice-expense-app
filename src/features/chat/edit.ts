// "Make the last one 250", "delete the petrol one": finding the entry and what changes. Pure, tested in Node.
import type { Timestamp } from '@react-native-firebase/firestore';

import type { StoredReply } from '@/features/commands/types';
import { describeFilter, matchesFilter } from '@/features/entries/filter';
import { matchesPatch } from '@/features/entries/patch';
import type { Entry, EntryPatch } from '@/features/entries/types';
import type { Edit } from '@/features/llm/assistant';
import { formatPKR } from '@/lib/money';
import { dateWithTimeOf } from '@/lib/time';

import { amountPatch } from './amount';

/** Older entries are changed in Activity, where you can see what you pick. */
export const EDIT_DAYS = 60;
const MAX_CHOICES = 5;

interface EditContext {
  /** The entry the app was asking about: that is what "it" means then. */
  target?: Entry | null;
  toTimestamp: (d: Date) => Timestamp;
}

/** What the edit does to this entry: only the fields that really change. */
function patchFor(e: Entry, { action, change }: Edit, ctx: EditContext): EntryPatch {
  if (action === 'delete') return { deleted: true };
  const after: EntryPatch = {};
  if (change.amount !== null) Object.assign(after, amountPatch(e, change.amount).after);
  if (change.description) after.description = change.description;
  if (change.source) after.source = change.source;
  if (change.category) after.category = change.category;
  const type = change.type ?? e.type;
  after.type = type;
  // An expense is always money out (the rules refuse anything else).
  after.direction = type === 'expense' ? 'outflow' : (change.direction ?? e.direction);
  after.person = type === 'loan' ? (change.person ?? e.person ?? null) : null;
  if (change.date) after.spentAt = ctx.toTimestamp(dateWithTimeOf(change.date, e.spentAt.toDate()));
  return Object.fromEntries(
    Object.entries(after).filter(([k, v]) => !matchesPatch(e, { [k]: v })),
  ) as EntryPatch;
}

/** The same fields as they are now, for Undo. */
export const currentValues = (e: Entry, patch: EntryPatch): EntryPatch =>
  Object.fromEntries(Object.keys(patch).map((k) => [k, e[k as keyof EntryPatch] ?? null]));

/** Never changes more than one entry: several matches become a choice. */
export function planEdit(edit: Edit, entries: Entry[], ctx: EditContext): StoredReply {
  const { last, amount, ...filter } = edit.which;
  const newestFirst = entries
    .filter((e) => !e.deleted)
    .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis() || (a.id < b.id ? 1 : -1));
  const described = amount !== null || Object.values(filter).some((v) => v !== null);

  let found: Entry[];
  if (described) {
    found = newestFirst.filter(
      (e) => matchesFilter(e, filter) && (amount === null || e.amount === amount),
    );
    if (last) found = found.slice(0, 1);
  } else {
    const it = ctx.target && !ctx.target.deleted ? ctx.target : newestFirst[0];
    found = it ? [it] : [];
  }

  const say = (title: string, detail: string): StoredReply => ({
    kind: 'answer',
    title,
    detail,
    lines: [],
    filter: null,
  });
  if (!found.length) {
    const what = [amount !== null && formatPKR(amount), described && describeFilter(filter)]
      .filter(Boolean)
      .join(' · ');
    return say('No matching entry found', `${what ? `${what} · ` : ''}last ${EDIT_DAYS} days`);
  }

  const options = found
    .map((e) => ({ entry: e, after: patchFor(e, edit, ctx) }))
    .filter((o) => Object.keys(o.after).length > 0);
  if (!options.length)
    return say(
      'Nothing to change',
      [formatPKR(found[0].amount), found[0].description].filter(Boolean).join(' · '),
    );
  // Changing the only match that differs would be a guess when several were meant.
  if (found.length === 1) {
    const [{ entry, after }] = options;
    return { kind: 'edit', entryId: entry.id, before: currentValues(entry, after), after };
  }
  return {
    kind: 'choose',
    options: options
      .slice(0, MAX_CHOICES)
      .map(({ entry, after }) => ({ entryId: entry.id, after })),
  };
}
