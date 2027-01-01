// "How much was it?": reading the answer, and finding what to ask about. Pure, tested in Node.
import type { Command } from '@/features/commands/types';
import type { Entry, EntryPatch } from '@/features/entries/types';
import type { ParsedEntry } from '@/features/llm/types';

const MISSING = 'amount missing';

const MULTIPLIER: [RegExp, number][] = [
  [/^(hundred|sau|سو)$/, 100],
  [/^(k|thousand|hazar|hazaar|ہزار)$/, 1_000],
  [/^(lakh|lac|lacs|lakhs|لاکھ)$/, 100_000],
  [/^(crore|cr|کروڑ)$/, 10_000_000],
];
/** Words that can surround a plain amount without changing it. */
const FILLER =
  /(?<=^|\s)(rs|pkr|rupees?|rupay|rupaye|rupye|only|just|it|was|its|for|about|sirf|ka|ke|ki|tha|thi|the|hai|روپے|روپیہ|تھا|تھے|کا|کے|صرف)(?=\s|$)/g;

/**
 * Reads a message that is nothing but an amount: "300", "Rs. 3,000", "3k", "1.5 lakh", "۳۰۰".
 * Anything else gives null and is left to the AI.
 */
export function parseAmount(text: string): number | null {
  const words = text
    .toLowerCase()
    // Urdu and Arabic digits.
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/(\d)[,٬](?=\d{3}(\D|$)|\d{2},)/g, '$1')
    .replace(/'/g, '')
    .replace(/₨|\/-|=/g, ' ')
    .replace(/\brs\./g, 'rs ')
    .replace(/[.!?۔]+(?=\s|$)/g, ' ')
    .replace(/(\d)(?=[^\d\s.])/g, '$1 ')
    .replace(/([a-z])(?=\d)/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(FILLER, '')
    .trim()
    .split(/\s+/);
  const [number, unit, ...rest] = words;
  if (rest.length || !/^\d+(\.\d+)?$/.test(number)) return null;
  const factor = unit ? MULTIPLIER.find(([re]) => re.test(unit))?.[1] : 1;
  const amount = factor ? Math.round(Number(number) * factor * 100) / 100 : 0;
  return amount > 0 ? amount : null;
}

/** Fills in the amount. Other reasons to check the entry stay. */
export function amountPatch(
  entry: Entry,
  amount: number,
): { before: EntryPatch; after: EntryPatch } {
  const reasons = (entry.reviewReason ?? '').split('; ').filter((r) => r && r !== MISSING);
  return {
    before: {
      amount: entry.amount,
      needsReview: entry.needsReview,
      reviewReason: entry.reviewReason,
    },
    after: { amount, needsReview: reasons.length > 0, reviewReason: reasons.join('; ') || null },
  };
}

const wordsOf = (s: string | null): string[] =>
  (s ?? '').toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? [];

/**
 * The AI read the answer as a note. It is still an answer when it has one amount and names nothing
 * new ("three hundred", "the medicine was 300"); otherwise ("100 for eggs") it is a new note.
 */
export function amountFromEntries(entries: ParsedEntry[], target: Entry): number | null {
  const [e, ...rest] = entries;
  if (!e?.amount || rest.length) return null;
  const named = wordsOf(e.description);
  return !named.length || named.some((w) => wordsOf(target.description).includes(w))
    ? e.amount
    : null;
}

const noAmount = (e: Entry) => !e.deleted && e.amount === null;

/**
 * The entry whose amount the newest reply asks for. After an answer, the next one missing in the
 * same note is asked, so several are asked one at a time.
 */
export function entryToAsk(commands: Command[], entries: Entry[]): Entry | undefined {
  const newest = commands[0];
  if (!newest) return undefined;
  const answered =
    newest.replyTo && newest.reply ? entries.find((e) => e.id === newest.replyTo) : undefined;
  const commandId = answered ? answered.commandId : newest.id;
  return entries
    .filter((e) => e.commandId === commandId && noAmount(e))
    .sort((a, b) => (a.id < b.id ? -1 : 1))[0];
}
