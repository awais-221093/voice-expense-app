# Data model (Firestore)

Shared contract between the mobile app and the future web dashboard. TypeScript source of truth:
`src/features/llm/types.ts` (enums) and `src/features/commands/types.ts`, `src/features/entries/types.ts`.

```
users/{uid}                       (may stay empty)
users/{uid}/settings/app
users/{uid}/commands/{commandId}
users/{uid}/entries/{entryId}
```

## commands/{commandId}
| field | type | notes |
|---|---|---|
| id | string | = doc id |
| transcript | string | **immutable**, non-empty |
| llmAttempts | `{at, provider, model, rawText, error, usage}[]` — `usage`: `{promptTokens, completionTokens}` \| null, absent before 2026-11-21 | **append-only** (one or more per update) |
| status | `pending \| ok \| needs_review \| failed` | created as `pending` |
| statusReason | string \| null | |
| attemptCount | number | processing runs that reached the network |
| nextRetryAt | Timestamp \| null | |
| entryIds | string[] | |
| createdAt | Timestamp | device clock, **immutable** |
| syncedAt | Timestamp \| null | serverTimestamp, audit only |
| updatedAt | Timestamp | |
| dismissedAt | Timestamp \| null | written as null on create; set when the user hides a failed / entry-less row (DECISIONS #7, #15) |
| preset | object \| null (optional) | a one-tap note: the entry's fields without `spentAt`, plus optional `date` ("YYYY-MM-DD"), `recurringId` and `committeeId`, saved without the AI (added 2027-01-01) |
| replyTo | string \| null (optional) | entry id whose missing amount this message answers (added 2027-01-01) |
| reply | object \| null (optional) | what the message did when it added no entry (added 2027-01-01). `{kind: 'edit', entryId, before, after}`: it changed an entry; `before` / `after` hold the same fields, for Undo. `{kind: 'answer', title, detail, lines, filter}`: the answer to a question as it was when asked; `filter` = which entries it counted. `{kind: 'choose', options: [{entryId, after}]}`: several entries fit the correction; the one the user taps turns it into an `edit`. `{kind: 'help'}`: a request that wasn't understood. Such commands have `entryIds: []` and `dismissedAt` set |
| meta | `{sttEngine, locale, recordingMode, appVersion}` | `sttEngine`: `on-device` \| `online` \| `typed`; `recordingMode`: `hold` \| `tap` \| `typed` (typed = keyboard note, added 2026-11-21) |

## entries/{entryId}
| field | type | notes |
|---|---|---|
| id | string | `${commandId}_${index}`; manual fix: `${commandId}_m${ms}` |
| commandId | string \| null | **immutable** |
| recurringId | string (optional) | the repeating entry it came from: a key of `settings/app.recurring` (added 2027-01-01) |
| committeeId | string (optional) | the committee an instalment (outflow) or payout (inflow) belongs to: a key of `settings/app.committees` (added 2027-01-01) |
| type | `expense \| savings \| loan \| committee \| other` | |
| direction | `inflow \| outflow` | `expense` ⇒ `outflow` |
| amount | number > 0 \| null | |
| currency | `"PKR"` | always |
| description, source, category | string \| null | English, lowercase source |
| person | string \| null (optional) | loans only, lowercase; absent on entries before 2026-11-21 (IDEAS I9) |
| spentAt | Timestamp | |
| needsReview | boolean | |
| reviewReason | string \| null | |
| confidence | number \| null | |
| edited | boolean | set true on any user edit |
| editedAt | Timestamp \| null | |
| original | object \| null | LLM values; **immutable** |
| deleted | boolean | soft delete only |
| createdAt | Timestamp | **immutable** |
| updatedAt | Timestamp | |

## settings/app
`knownSources, categories, llmProvider, llmModels {groq, openrouter}, fallbackEnabled, sttLocale, allowOnlineSttFallback, recordingMode, silenceTimeoutSec, monthlyBudget` (`monthlyBudget`: PKR number or `null`, added 2026-11-21). API keys are never stored here.

`recurring` (map by id, added 2027-01-01): `{id, fields, every: 'week' | 'month', start, handledUntil, active}`. `fields` = an entry without `spentAt`; `start` = first due day; `handledUntil` = last due day added or skipped; stopped ones keep `active: false`. The command added for a due day has the id `{recurringId}_{day}`, so it can't be added twice. Write one item at a time (`recurring.{id}`).

`committees` (map by id, added 2027-01-01): `{id, name, amount, months, start, paidBefore, payoutMonth, handledUntil, active}`. `amount` = one instalment; `start` = first instalment day; `paidBefore` = paid before it was tracked; `payoutMonth` = "YYYY-MM" or `null` (not known yet). What is paid is never stored: it is counted from the linked entries.

## Rules for any writer (app or dashboard)
- Never change `transcript`, `createdAt`, `commandId`, `original`; never edit/remove `llmAttempts` items.
- Every entry edit sets `edited: true`, `editedAt`, `updatedAt`.
- No hard deletes (rules forbid them).
- New fields must be optional and added to rules + types + this file together.
