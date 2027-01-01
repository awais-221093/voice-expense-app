// Answers a question from the saved entries. The AI never sees them. Pure, tested in Node.
import type { AnswerReply } from '@/features/commands/types';
import { describeFilter, formatPeriod, matchesFilter } from '@/features/entries/filter';
import { expenseTotals, loanBalances, monthInsights } from '@/features/entries/insights';
import type { Entry } from '@/features/entries/types';
import type { Question } from '@/features/llm/assistant';
import { formatPKR } from '@/lib/money';
import { localISODate, parseISODate, startOfMonth } from '@/lib/time';

const LIST_MAX = 5;
/** Two years back at most, so one question can't load the whole history. */
const MAX_DAYS = 731;
const DAY_MS = 86_400_000;

/**
 * Words that usually ask a question or correct an entry, in English, Roman Urdu and Urdu.
 * A wrong guess costs one more AI call, never a wrong result.
 */
const QUESTION =
  /[?؟]|\b(how (much|many)|what|when|which|who|show|list|tell me|total|kitn[aeiy]|kab|kaun|kis|batao|bata|dikhao|dikha|hisab)\b|کتن[اےی]|کب|کون|کس|بتاؤ|بتا|دکھاؤ|حساب/i;
const CORRECTION =
  /\b(delete|remove|cancel|change|correct|fix|update|edit|rename|instead|actually|wrong|should be|make (it|that|this|the)|last one|that was|it was|hata ?(o|do)|mita ?(o|do)|badal|badlo|kar ?do|galat|wal[aie])\b|ہٹا|مٹا|حذف|بدل|کر دو|غلط|وال[اےی]/i;
export const looksLikeRequest = (text: string) => QUESTION.test(text) || CORRECTION.test(text);

/** The days a question covers: what was said, else this month (a list looks back a year). */
export function periodOf(q: Question, now: Date): { from: string; to: string } {
  const today = localISODate(now);
  const back = (from: string, days: number) => {
    const d = parseISODate(from);
    return localISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() - days));
  };
  const min = (a: string, b: string) => (a < b ? a : b);
  const max = (a: string, b: string) => (a > b ? a : b);

  const end = min(q.to ?? today, today);
  const start =
    q.from ?? (q.measure === 'list' && !q.to ? back(today, 365) : `${end.slice(0, 7)}-01`);
  const from = min(start, end);
  return { from: max(from, back(today, MAX_DAYS)), to: max(end, back(today, MAX_DAYS)) };
}

/** What to load before `answerQuestion`. */
export function entriesNeeded(q: Question, now: Date): 'loans' | { from: Date; to: Date } {
  if (q.measure === 'balance') return 'loans';
  const { from, to } =
    q.measure === 'budget'
      ? { from: localISODate(startOfMonth(now)), to: localISODate(now) }
      : periodOf(q, now);
  const last = parseISODate(to);
  return {
    from: parseISODate(from),
    to: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1),
  };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const count = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

export function answerQuestion(
  q: Question,
  entries: Entry[],
  o: { now: Date; monthlyBudget: number | null; categoryLimits: Record<string, number> },
): AnswerReply {
  if (q.measure === 'balance') return balanceAnswer(q, entries);
  if (q.measure === 'budget') return budgetAnswer(q, entries, o);

  const period = periodOf(q, o.now);
  const filter = {
    type: q.type,
    direction: q.direction,
    category: q.category,
    source: q.source,
    person: q.person,
    text: q.text,
    ...period,
  };
  const found = entries
    .filter((e) => matchesFilter(e, filter))
    .sort((a, b) => b.spentAt.toMillis() - a.spentAt.toMillis());
  const counted = `${describeFilter(filter)} · ${formatPeriod(period.from, period.to)}`;
  // Nothing to open when nothing was found.
  const reply = (title: string, lines: string[] = []): AnswerReply => ({
    kind: 'answer',
    title,
    detail: counted,
    lines,
    filter: found.length ? filter : null,
  });
  if (!found.length) return reply('Nothing found');

  if (q.measure === 'count') return reply(count(found.length));
  if (q.measure === 'list')
    return reply(
      found.length > LIST_MAX ? `Latest ${LIST_MAX} of ${found.length}` : count(found.length),
      found.slice(0, LIST_MAX).map(line),
    );

  const priced = found.filter((e) => e.amount !== null);
  const missing = found.length - priced.length;
  const note = missing ? [`${count(missing)} without an amount not counted.`] : [];
  if (!priced.length) return reply('No amounts to add up', note);

  if (q.measure === 'biggest')
    return reply(line(priced.reduce((a, b) => (b.amount! > a.amount! ? b : a))), note);

  const { inflow, outflow } = monthInsights(priced, o.now, o.now).total;
  const sums = [
    { amount: outflow, word: q.type === 'expense' ? '' : ' out' },
    { amount: inflow, word: ' in' },
  ].filter((s) => s.amount > 0);
  const days =
    Math.round((parseISODate(period.to).getTime() - parseISODate(period.from).getTime()) / DAY_MS) +
    1;
  if (q.measure === 'average')
    return reply(
      `${sums.map((s) => formatPKR(Math.round(s.amount / days)) + s.word).join(' · ')} a day`,
      [`${sums.map((s) => formatPKR(s.amount) + s.word).join(' · ')} in ${days} days`, ...note],
    );
  return reply(sums.map((s) => formatPKR(s.amount) + s.word).join(' · '), [
    count(priced.length),
    ...note,
  ]);
}

const line = (e: Entry) =>
  [
    formatPKR(e.amount),
    e.description,
    e.spentAt.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
  ]
    .filter(Boolean)
    .join(' · ');

function balanceAnswer(q: Question, entries: Entry[]): AnswerReply {
  const open = loanBalances(entries.filter((e) => !e.deleted)).filter(
    (b) => !q.person || b.person.split(/\s+/).includes(q.person) || b.person === q.person,
  );
  const lines = open.map(({ person, balance }) =>
    balance > 0
      ? `${capital(person)} owes you ${formatPKR(balance)}`
      : `You owe ${person} ${formatPKR(-balance)}`,
  );
  const base = { kind: 'answer', detail: 'All loans so far', filter: null } as const;
  if (!lines.length)
    return {
      ...base,
      title: q.person ? `Nothing open with ${q.person}` : 'No open loans',
      lines: [],
    };
  return lines.length === 1
    ? { ...base, title: lines[0], lines: [] }
    : { ...base, title: `${lines.length} open loans`, lines };
}

function budgetAnswer(
  q: Question,
  entries: Entry[],
  o: { now: Date; monthlyBudget: number | null; categoryLimits: Record<string, number> },
): AnswerReply {
  const live = entries.filter((e) => !e.deleted);
  const budget = q.category ? (o.categoryLimits[q.category] ?? null) : o.monthlyBudget;
  const name = q.category ? ` for ${q.category}` : '';
  const base = { kind: 'answer', lines: [] as string[], filter: null } as const;
  if (budget === null)
    return {
      ...base,
      title: q.category ? `No limit is set${name}` : 'No monthly budget is set',
      detail: 'You can set one in Profile.',
    };
  const spent = expenseTotals(
    live.filter((e) => !q.category || (e.category ?? 'other') === q.category),
    o.now,
  ).month;
  return {
    ...base,
    title:
      spent <= budget
        ? `${formatPKR(budget - spent)} left${name} this month`
        : `${formatPKR(spent - budget)} over the limit${name} this month`,
    detail: `Spent ${formatPKR(spent)} of ${formatPKR(budget)}`,
  };
}
