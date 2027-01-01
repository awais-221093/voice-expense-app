# Plan: ten chat features

Status: **done** 2027-01-01, not yet tried on a phone (ISSUES #32). One branch + PR per step, in this order.
The user approved the data additions on 2027-01-01. Each field is added to the types and `DATA_MODEL.md` by the
step that first uses it. The app is in testing, so no old data needs migrating.

## Approach (applies to every step)

**1. Normal notes can't get worse.** The prompt that turns notes into entries stays as it is. Questions and
edits get their own *assistant* prompt. A note takes the first path that fits:

1. **Local, no AI, works offline:** quick buttons, repeating entries, and a plain number that answers "How much?".
2. **Assistant prompt:** the text looks like a question or an edit ("how much", "kitna", "delete", "change", "?").
3. **Note prompt (today's):** everything else. If it finds no entry, the assistant prompt gets one try before the
   reply says it failed. If the assistant says "this is a note", the note prompt runs.

**2. The AI understands, the app calculates.** For a question the AI only returns a filter (what, category,
person, dates), checked with zod. The app does the maths on the saved entries. Entries are not sent to the AI.

**3. One pipeline.** Everything sent in the chat is still a `command`, handled by the same queue (retry,
offline, no duplicates thanks to fixed entry ids). No second queue.

**4. Derived when possible.** A reply is stored only when it can't be rebuilt later (an answer, an edit).

**5. Tested logic.** Parsing, matching, dates, totals and CSV are pure functions with unit tests, using Node's
built-in runner through `tsx` (`npm test`, no new dependency; checked that it works here).

**6. Nothing is lost.** Every change made by talking has Undo. Deletes stay soft.

## Data additions (all optional; old data stays valid)

| Where | Field | For |
|---|---|---|
| `commands` | `preset` — ready-made entry fields | quick buttons, repeating entries (no AI) |
| `commands` | `replyTo` — entry id | the answer to "How much?" |
| `commands` | `reply` — `{kind, text, query}` or `{kind, entryId, before, after}` | answers, edits + Undo |
| `entries` | `recurringId`, `committeeId` | which repeat or committee it belongs to |
| `settings/app` | `recurring`, `committees` — maps by id | rent, internet, committees |

- The current security rules already allow these fields, so **nothing needs deploying**. Maps (not lists) in
  settings, so two devices editing different items don't overwrite each other.
- A finished question or edit has no entries. It sets the existing `dismissedAt`, so it never shows under
  *Needs attention* and needs no new index.

## Steps

### 1. `feat/note-pipeline` — groundwork
`npm test`; split the queue's work into the three paths above behind one `resolveNote()`; the new optional
fields in types and `DATA_MODEL.md`. No visible change.
**Done when** existing notes give the same result, with tests for the routing and for `reply.ts`.

### 2. `feat/useful-replies` — totals in the reply (idea 4)
Under the newest success reply only: "Today ₨ 850 · ₨ 4,200 left this month" ("left" needs a budget; otherwise
this month's total). Live, not stored. Older replies stay short, because their totals would be out of date.

### 3. `feat/quick-category` — fix the category on the reply (idea 6)
The category shows as a small chip on each entry line; tapping it opens the list in place. Saves at once and
keeps the "no amount" flag if the amount is still missing.

### 4. `feat/ask-missing-amount` — "How much?" (idea 2)
When an entry has no amount, the reply asks for it and a "Replying to: medicine" bar shows above the text box
(✕ to cancel). "300", "3k", "Rs 300" or "1.5 lakh" is read on the phone, also offline. Other wording is read by
the note prompt together with the first note. Anything that is clearly a new note is saved as a new note.
Several missing amounts are asked one at a time.

### 5. `feat/quick-buttons` — one-tap entries (idea 5)
Up to 5 buttons above the text box, from the last 60 days: same description + amount + source, at least 3 times,
most used first. Hidden while typing or recording. A tap adds it as a normal message; Undo by opening the entry
or with the toast. A double tap can't add it twice.

### 6. `feat/ask-questions` — questions in the chat (idea 1)
Answers: total, count, biggest, list (top 5), loan balance per person, budget left. By type, category, source,
person, word and dates (up to 12 months back). The reply always says what was counted: "Food, 1–31 January:
₨ 4,200 in 12 entries", and tapping it opens those entries in Activity. If the question isn't understood, the
reply shows three examples instead of guessing. English, Urdu and Roman Urdu.

### 7. `feat/edit-by-talking` — fix or delete by talking (idea 3)
"Make the last one 250", "delete the petrol one", "change it to transport". The AI returns what to find and what
to change; the app finds it among the last 60 days. One match: done, with the old and new values and **Undo**
on the reply. Several: the reply lists up to 5 to tap. None: it says so. Never more than one entry per message.

### 8. `feat/weekly-summary` — Sunday summary (idea 8)
A card in the chat from Sunday 8 pm for Monday–Sunday: total spent, biggest category, change from the week before,
money in. Derived, so it follows later edits and also appears for past weeks. Empty weeks are skipped.

### 9. `feat/repeating-entries` — rent, internet (idea 7)
Profile → *Repeating entries*, or "Repeat" on an entry's details. Weekly or monthly (day 31 = last day of a short
month). On the day, a card in the chat asks "Add rent ₨ 25,000?" → **Add · Change · Skip**. Never added without a
tap. Missed ones are asked one at a time, oldest first. The entry id comes from the repeat + date, so two phones
can't add it twice. A phone notification on the due day, if notifications are allowed.

### 10. `feat/committee-tracker` — committees (idea 9)
Set up name, instalment, number of months, start and payout month. Shows paid 5 of 12, left to pay, payout due and
received. Instalments use step 9's card. Spoken "paid committee" links by itself when there is one active
committee; with several, by name or amount, otherwise the reply asks which one.

### 11. `feat/export-csv` — export (idea 10)
Activity → Export: this month (with the current filter) or everything. Opens in Excel with Urdu and ₨ intact;
text that starts like a formula is made safe; the file is deleted from the phone's cache afterwards.
New native package `expo-sharing`: needs a rebuild.

## Order, and why
Small visible wins first (2, 3). Step 4 tries out the local path before 5 and 9 depend on it. Questions (6) come
before edits (7): reading is safe, so the assistant prompt is proven before it can change data. Repeats (9) come
before committees (10), which reuse them. Export is independent, and last because it needs a new build.

## Risks
| Risk | What limits it |
|---|---|
| The chat itself hasn't run on a phone yet (ISSUES #27) | Test it first; every step builds on it |
| Assistant prompt misreads a message | Filters are validated and shown in the reply; edits have Undo; fixtures in `npm run eval` |
| Prompts can't be measured on this PC | No AI key in `.env`. With one (Groq is free), steps 6 and 7 are checked with the eval script before merging |
| Too much above the text box | One thing at a time: reply bar, then due card, then quick buttons |

## Questions to ask when a step starts
One at a time: step 8 (time and day), step 9 (notification on or off by default), step 10 (how your committee works).

## Done criteria (every step)
Unit tests, typecheck, lint and the Android bundle are clean; docs updated; PR with Verify steps, merged in order.
