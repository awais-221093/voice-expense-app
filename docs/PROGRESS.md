# Progress log

Newest first. Each entry: what changed, which branch, how to verify.

## 2027-01-01 — Full phone storage

`fix/storage-full`: a warning when space runs low, with a button to the phone's storage settings. When the phone is full, notes and changes wait in memory and save by themselves once there is space. Checked with unit tests, typecheck, lint and the Android bundle; **not run on a device** (ISSUES #35).

## 2027-01-01 — Ten chat features

Plan: `docs/plans/CHAT_FEATURES_PLAN.md`. One PR per step. Checked with unit tests, typecheck, lint and the Android bundle; **not run on a device** (ISSUES #32).

1. **`feat/note-pipeline`**: Groundwork: one place decides what a note means (`commands/resolve.ts`), one shared AI runner (`llm/ask.ts`), and unit tests (`npm test`). Notes behave as before2. **`feat/useful-replies`**: Totals under the newest expense reply: "Today ₨ 850 · ₨ 4,200 left this month". Live, so an edit or delete updates it; without a budget it shows the month so far3. **`feat/quick-category`**: The category is a chip on each expense line in the chat: tap it to change it in place. A "please check" flag stays until the flagged part itself is fixed4. **`feat/ask-missing-amount`**: When an amount is missing the reply asks "How much for medicine?" and the next message answers it. "300", "3k", "Rs 300", "1.5 lakh" or "۳۰۰" are read on the phone, also offline; other wording goes through the AI. ✕ skips it, "Add amount" brings it back, and the answer can be undone5. **`feat/quick-buttons`**: One-tap buttons above the text box for things logged at least 3 times in the last 60 days with the same price and source (up to 5). They work offline, a double tap adds only one, and the reply has Undo6. **`feat/ask-questions`**: Questions in the chat: totals, counts, daily average, biggest, latest, loan balances and budget left, in English, Urdu or Roman Urdu. The AI only works out what is asked, the app calculates, and "Show entries" opens exactly those entries in Activity7. **`feat/edit-by-talking`**: Correct or delete an entry by message ("make the last one 250", "delete the petrol one"). The reply shows the old and new values with Undo; several matches are listed to tap, and only one entry can change per message8. **`feat/weekly-summary`**: A summary in the chat every Sunday at 8 pm: spent, biggest category, change from the week before, and money in. It is worked out from the entries, so later edits show; past weeks appear between the notes (last 60 days)9. **`feat/repeating-entries`**: Repeating entries (rent, internet), weekly or monthly, from Profile or "Repeat this entry" on any entry. On the day the chat asks "Add rent ₨ 25,000?" with Add · Change · Skip, and a notification comes at 9 am. Missed ones are asked one at a time10. **`feat/committee-tracker`**: Committee tracker in Profile: paid 5 of 12, left to pay, next instalment and payout (the month can be added later). The chat asks about each instalment, and "paid committee" is linked by itself, or by name or amount when there are several11. **`feat/export-csv`**: Activity → Export: the list as shown, or everything, as a CSV for Excel (Urdu kept, formula-like text made safe) through the share menu. Needs a rebuild: new native package `expo-sharing`
<!-- steps -->

## 2027-01-01 — Audit 2: bugs and APK security

Report and status: `docs/AUDIT.md`, *Audit 2* (#198). One PR per group:

- **Bugs:** salary entry rejected and crashing Insights (#199), AI replies (#200), settings after switching account and Wi-Fi without internet (#201).
- **Security:** Gemini key out of the URL (#202), screen privacy with the app lock (#203), APK hardening (#204), release signing (#205).

Verified: typecheck ✓, lint ✓, Android bundle ✓, mocked checks for AI replies and salary totals, generated manifest and signing config inspected. No APK was built and nothing ran on a device (ISSUES #29–#31).

## 2027-01-01 — Chat as the main screen

Branch `feat/chat-home` (DECISIONS #31–#33). Before it, `fix/missing-build-files` (#196): logo and two native dependencies were missing from a clean build.

- **Chat tab** opens first: text box + mic, my notes on the right, the app's replies on the left (added / check it / retrying / failed with the reason). History is kept and loads on scroll.
- **Details screen** (`/entry`) replaces the bottom sheet. Tap a success reply to edit; tap a failed one to add it by hand; Retry is on the reply.
- **Overview tab** is the old Home. Tab-bar mic, pop-ups and "Default input" removed.
- Toasts are a store, which also fixes the API keys screen crashing on open. Spending-limit alerts run above the tabs, so they fire while in Chat.

Verified: typecheck ✓, lint ✓, `npx expo export --platform android` ✓, reply texts checked for every outcome. Not run on a device (ISSUES #27).

## 2026-11-28 — Manual testing issue fixes (28/11 batch)

Branch `fix/issues-28nov`. Three issues from manual testing:

1. **STT prompt improvements** (ISSUES #23, #25): System prompt v3 — explicit guidance that input is on-device STT with common errors (e.g. "celery" → "salary"), low-confidence flagging for nonsensical items, default source "salary" for expenses. Schema normaliser also enforces the default. Added a few-shot example.
2. **Triple loader removed** (ISSUES #24): Mic button no longer shows a spinner during the "understanding" phase (toast already shows it). The Needs Attention section hides the command the toast is currently watching to avoid duplicate feedback.
3. **Default source "salary"** (ISSUES #25): Both in the prompt instructions and as a code-level fallback in the schema normaliser.

Verified: typecheck ✓, lint ✓ (app + eval script). Device verification needed.

## 2026-11-28 — All 12 NEW_FEATURES built

All features from `NEW_FEATURES.txt.txt` implemented across 11 PRs into `staging`:

| # | Feature | PR | Status |
|---|---------|-----|--------|
| 1 | AI spending insights (LLM analysis) | #192 | Merged |
| 2 | Multi-provider AI (OpenAI, Anthropic, Gemini) | #191 | Merged |
| 3 | Per-category spending limits with toast | #188 | Merged |
| 4 | Monthly salary with arrival banner | #190 | Merged |
| 5 | Empty home screen improvement | #183 | Merged |
| 6 | Default input mode setting | #184 | Merged |
| 7 | Mic modal from home screen top-right | #189 | Merged |
| 8 | Native date picker in Edit Entry | #185 | Merged |
| 9 | Pull-to-refresh + rate limiting | #182 | Merged |
| 10 | Sticky collapsing header | #186 | Merged |
| 11 | Min tappable area audit + fixes | #182 | Merged |
| 12 | Insights pie chart and daily bars | #187 | Merged |

**Packages user must install:** `npx expo install @react-native-community/datetimepicker react-native-svg` then rebuild dev client.

## 2026-11-28 — Bug fixes from manual testing

PRs #178 (firestore rule), #179 (UI fixes), #180 (speech fixes) into `staging`.

- **Firestore rule** (#178): `llmAttempts` update now allowed when it starts empty.
- **Currency spacing** (#179): `₨1,250` → `₨ 1,250` throughout the app.
- **TypeNoteSheet keyboard** (#179): switched to `behavior="padding"` + safe-area bottom inset.
- **EditEntrySheet insets** (#179): bottom safe-area padding so Delete isn't behind the nav bar; Save button shrunk.
- **Duplicate keys** (#179): `useCollection` now overlays Firestore doc ID as `id`.
- **STT stop error** (#180): errors during intentional stop/release are ignored, so transcript is delivered.
- **Mic permission timing** (#180): removed first-run auto-nav to speech-setup on login; check happens on first mic press instead.

Verified: typecheck ✓, lint ✓. Device verification needed for all UI/speech changes (ISSUES #16–#22).

## 2026-11-25 — App icon, splash and logo

Branch `feat/app-icon-splash` (plan: `docs/plans/APP_ICON_SPLASH_PLAN.md`).
- `scripts/brand/generate-icons.ts` + `npm run icons`: one SVG mark (gold-coin mic with sound waves on teal), rendered with `@resvg/resvg-js` into icon, adaptive foreground/background, monochrome (themed), splash and a 512 px logo.
- Splash uses the mark at `imageWidth` 200; the sign-in screen shows the logo. Unused Expo template assets removed.
- COMMANDS §8 (icons) and §9 (standalone release APK, arm64 only).
- Verified: preview sheet reviewed (circle, squircle, mono, 48 px, splash); typecheck ✓, lint ✓, `npx expo export --platform android` ✓. Device check after a rebuild (ISSUES #10).

## 2026-11-25 — UX audit 2 built; sign-up, password reset, theme

PRs #158–#174 into `staging`, one per finding or task (Status list in `docs/UX_AUDIT.md`).
- #158 the audit report (U19–U32: first run and failure messages).
- Fixes: U21 short-press hint · U19 speech-service screen · U20 online / type way out on speech setup · U26 failure reason + Fix on the result card · U29 app-lock lock-out · U22 plain speech errors · U23 download status · U27 offline command row · U28 plain load errors, Insights no zeros · U30 key link + auto-test · U24 setup re-check · U25 online-STT copy · U32 amount hint · U31 Forgot password (DECISIONS #29).
- Pending tasks: in-app sign-up (#172, DECISIONS #28), theme setting (#174, DECISIONS #30). The app icon is blocked on a dev-dependency install (PENDING #1).
- Verified: typecheck ✓, lint ✓ on the full chain, `npx expo export --platform android` ✓ (5.5 MB bundle). Not yet run on a device.
- Next (user): `npm run prebuild:clean` + rebuild (permission texts), device checks (ISSUES #15).

## 2026-11-21 — First native build: Kotlin 2.4 for Firebase

Branch `fix/kotlin-version`. The first `npm run android` failed in `:react-native-firebase_auth:compileDebugKotlin`
("compiled with an incompatible version of Kotlin … metadata is 2.4.0, expected 2.2.0").
- `app.json` → `expo-build-properties` `android.kotlinVersion: "2.4.0"` (DECISIONS #27).
- COMMANDS §4: Build-Tools 36.0.0 is also needed; Gradle timeouts for slow/tethered connections.
- Verify (user): `npx expo prebuild --platform android` → `android/gradle.properties` has `android.kotlinVersion=2.4.0` → `npm run android` passes `compileDebugKotlin`.

## 2026-11-21 — All IDEAS built (I1–I10 + developer ideas)

PRs #137–#149 into `staging`, one per idea (Status list in `docs/IDEAS.md`).
- I1 Test key · I2 type a note (meta 'typed') · I3 month comparison · I4 category → Activity · I5 add again today · I6 daily reminder · I7 app lock · I8 monthly budget · I9 loan balances (entries.person, prompt v2) · I10 launcher shortcut (instead of widget/tile) · token usage per attempt · persisted debug log.
- Data model: `meta.sttEngine/recordingMode` 'typed', `settings.monthlyBudget`, `entries.person`, `llmAttempts[].usage` (DATA_MODEL; DECISIONS #21–#26, #11 updated). Rules updated for `person`.
- New native deps: expo-notifications, expo-local-authentication, expo-file-system (COMMANDS §7), plus `plugins/withRecordShortcut.js`.
- One slip merged and was fixed forward: #142's budget parser regex (fixed in #143).
- Verified: typecheck ✓ and lint ✓ gate every PR; tsx smoke tests for describeReason, pingProvider, previousSpend, loanBalances + parser, planReminders, token usage; plugin checked with Android-only `compileModsAsync`; `npx expo export --platform android` ✓ and expo-doctor 20/20 on staging @ #149. Not yet run on a device.
- Next (user): `npm run prebuild:clean` + rebuild, `npm run firebase:deploy`, `npm run eval`.

## 2026-11-21 — UX audit U1–U18 built

PRs #116–#135 into `staging`, one per finding (see the Status list in `docs/UX_AUDIT.md`).
- Two slips merged and were fixed forward right away: #118 broke a string literal (fixed in #119), #127 had a lint error (fixed in #128). Every PR is now gated on typecheck + lint before it is opened.
- Verified: typecheck ✓, lint ✓, `npx expo export --platform android` ✓ on staging @ #135. Not yet run on a device.

## 2026-11-21 — Audit fixes C1–C8

PRs #106–#111 plus `docs/audit-hygiene`, all into `staging`.
- C1 mic ignores presses while stopping · C2 readiness re-checked on press (closes ISSUES #11) · C3 setup → Profile uses `dismissTo` · C4 Profile model field stays in sync · C5 promise rejections handled · C6 queue reruns after a mid-run trigger · C7/C8 stale comments and ISSUES #6.
- Verified: `npm run typecheck` ✓ and `npx expo lint` ✓ on every PR; `npx expo export --platform android` ✓ on the final staging. Not yet run on a device.
- C9: Expo patch updates (#113), expo-doctor 20/20; dev build needs a rebuild. C10: filler log files removed (user OK).

## 2026-11-21 — Post-generation audit: plan, CLAUDE.md, code / UX / product reports

PRs #101–#105 into `staging` (docs only, no code changes).
- `docs/WORKPLAN.md`: phases A–E. `CLAUDE.md`: commit rules, audit workflow, no silent requirement changes.
- `docs/AUDIT.md`: typecheck, lint and the Android bundle export are clean, so there are no compile errors. 10 runtime/hygiene findings (C1–C10); fixes wait for confirmation.
- `docs/UX_AUDIT.md`: 18 findings (U1–U18). `docs/IDEAS.md`: 10 tagged feature proposals (I1–I10).
- Verify: read the four docs; next step is the user choosing which findings to fix.

## 2026-11-13 — Package rename + bottom tab navigation

Branches: `chore/rename-package` → `feat/tab-navigation` (stacked on `chore/install-deps`).
- Android package is now `com.voiceexpense.app` (register this in Firebase).
- Tabs: Home · Activity · [raised mic] · Insights · Profile. Recording, result card, toasts and the edit sheet moved into an app-wide `RecorderProvider`, so the mic works from every tab.
- New: Activity (month history, filters, search), Insights (spent, daily average, in/out/net, category & source bars, per type). Settings moved into Profile.
- Verified: `npm run typecheck` ✓, `npx expo lint` ✓, `npx expo export --platform android` bundles ✓. Not yet run on a device.

## 2026-11-13 — Packages installed, typecheck + lint green

Branch `chore/install-deps` (from `docs/agent-tracking`). User asked the agent to run installs this time.
- Installed everything in COMMANDS §1 (versions in package.json); added `@types/node` + `scripts/tsconfig.json`.
- Fixed RN Firebase v27 type imports; fixed 3 React Compiler lint errors (result card now derived in render).
- ESLint + Prettier configured; sources formatted.
- `npm run typecheck` ✓, `npx expo lint` ✓, `npx expo-doctor` 20/20 ✓.
- Offline smoke test with tsx: parser handles fenced/bare-array/garbage output; fallback after invalid JSON + 401 works.
- Next (user): Firebase setup + `google-services.json` → `npx expo prebuild` → `npx expo run:android --device`; `.env` keys → `npm run eval`.

## 2026-11-13 — Phases 0–4 code written (unverified)

**Branches** (stacked, each from the previous one):
`feat/phase-0-setup` → `feat/llm-extraction` → `feat/settings-store` → `feat/speech` → `feat/firestore-data` → `feat/home-ui`.
`main` holds the initial scaffold; `staging` branches from it. No remote yet, so no PRs (ISSUES #6).

**Done**
- Repo set up: CLAUDE.md (agent + git rules), COMMANDS.md (user-run commands), docs/ (plan, decisions, setup, data model, tasks, issues, assumptions, ideas).
- app.json: Android only, package `com.voiceexpense.app`, RN Firebase / speech / secure-store / build-properties plugins.
- Auth: email sign-in, session gate, splash held until session restored.
- Speech: recorder hook (both modes), readiness checks, setup screen, mic button.
- LLM: shared prompt/parser/client/orchestrator, 42 eval fixtures, `npm run eval`.
- Data: Firestore types, repos, status lifecycle, offline-aware queue, rules, indexes.
- UI: home (totals, list, result card, Undo), edit sheet, settings, debug log.

**Not verified** — packages aren't installed yet, so nothing has been typechecked, linted or run.

**How to verify (user)**
1. COMMANDS §1–3 → send Claude any `tsc` / lint errors.
2. SETUP §1–4, COMMANDS §4–5 → build on phone.
3. Walk through TASKS "U" items for Phases 0–4.
4. COMMANDS §6 → send the eval output.
