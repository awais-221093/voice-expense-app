# Tasks

Live checklist. `[x]` done · `[~]` code written, needs verification · `[ ]` to do.
Owner: **A** = agent (code), **U** = user (installs, console, phone).

## Phase 0 — Setup
- [x] A  Git repo, `main` + `staging`, branch-per-task workflow (CLAUDE.md)
- [x] A  COMMANDS.md, SETUP.md, planning docs
- [x] A  app.json (Android package, plugins, minSdk 33), eas.json, firebase.json, .gitignore secrets
- [x] A  Remove template demo screens
- [x] A  Theme, UI primitives, Firebase module, auth hook, sign-in, Stack.Protected gate
- [x] A  Install packages (COMMANDS §1–3); typecheck, lint and expo-doctor pass
- [ ] U  Firebase project, Android app, `google-services.json`, auth user (SETUP §1–2)
- [ ] U  Push repo to GitHub (needed for PRs) — see ISSUES #6
- [ ] U  Dev build on phone; sign in; restart app → still signed in

## Phase 1 — On-device speech
- [~] A  useVoiceRecorder (hold/tap, 300 ms min, 30 s cap, silence timer, segment merge)
- [~] A  Readiness check, speech-setup screen, model download trigger
- [~] A  MicButton with pulse, haptics, a11y labels
- [ ] U  Verify both modes in airplane mode (English, then Urdu)

## Phase 2 — LLM extraction
- [x] A  Shared types, parser/normaliser, prompt (12 few-shots)
- [x] A  Provider client (Groq/OpenRouter), extraction orchestrator, fallback
- [x] A  Settings store + SecureStore keys + settings UI
- [x] A  42 fixtures + `npm run eval`
- [ ] U  Run eval on both providers; share output
- [ ] A  Tune prompt until ≥ 90 % on both

## Phase 3 — Firebase integration
- [x] A  Rules + indexes
- [~] A  Command create → batch result write; listeners; home list; totals; result card + Undo
- [~] A  Edit sheet, soft delete + Undo, Retry / Fix manually / Dismiss
- [x] A  Rules + indexes deployed to voice-expense-app-8262a (2026-11-21, CLI with --project; repo not linked)
- [ ] U  End-to-end test on phone

## Phase 4 — Offline and reliability
- [~] A  Queue: start/foreground/reconnect/timer triggers, backoff, give-up, no double processing
- [~] A  Offline chip; re-queue after key/model change
- [ ] U  Airplane mode → speak → force kill → reopen → reconnect: parsed once, no duplicates
- [ ] U  Wrong API key → `failed` with clear reason, no retry loop

## Navigation (user request)
- [x] A  Package renamed to `com.voiceexpense.app`
- [~] A  Bottom tabs with raised centre mic; RecorderProvider for all tabs
- [~] A  Home tab redesign, Activity tab, Insights tab, Profile tab (settings moved)
- [ ] U  Check on device: holding the tab-bar mic feels right; overlay never hides important content

## Chat as the main screen (user request 2027-01-01)
- [x] A  Chat tab, derived replies, details screen, Overview tab
- [ ] U  `npm run prebuild:clean` + rebuild (date picker and svg are now linked), then check on device (ISSUES #26, #27)

## Audit 2 (user request 2027-01-01)
- [x] A  D1–D6 and S1–S6 fixed (#199–#205)
- Deferred (user, 2027-01-01): release keystore (COMMANDS §10) and other store work, until the app is published or shared
- [ ] U  Build the APK and check it on the phone (ISSUES #30)

## Phase 5 — Polish
- [x] A  App icon + splash artwork (talking coin, `npm run icons`)
- [~] A  Onboarding: first-run permission + model check flow review (speech setup opens once on first run)
- [ ] A  Copy review, reduced-motion and large-text pass
- [ ] U  Measure end-of-speech → result card (< 2 s target)

## Phase 6 — Hardening
- [ ] A  Rules tests with emulator (`@firebase/rules-unit-testing`)
- [x] A  Unit tests for the pure logic (`npm test`)
- [ ] A  README rewrite (privacy note), release build steps
- [ ] U  Confirm no secrets in git history

## Post-generation audit (2026-11-21, see docs/WORKPLAN.md)
- [x] A  Work plan, CLAUDE.md rules, code / UX / product reports
- [x] A  AUDIT C1–C6 runtime fixes; C7–C8 doc hygiene
- [x] A  `npx expo install --fix` (AUDIT C9) — expo-doctor 20/20
- [ ] U  Rebuild the dev build (native `expo-dev-client` changed; COMMANDS §4)
- [x] A  AUDIT C10: filler housekeeping log files removed (user OK 2026-11-21)
- [x] A  UX audit U1–U18 built (#116–#135)
- [x] A  Ideas I1–I10 + developer ideas (#137–#149)
- [ ] U  `npm run prebuild:clean` then rebuild the dev build: new native modules (notifications, local-authentication, file-system) and the launcher-shortcut plugin
- [x] A  Current rules (entries.person, I9) deployed with the indexes
- [ ] U  `npm run eval` on both providers: prompt v2 adds `person` (I9)
- [ ] U  On device: check the UX changes (each PR has a Verify step)
- [ ] U  On device: verify the C1–C6 fixes (each PR has a Verify step)
- [x] A  UX audit 2 (first run and failures) U19–U32 built (#158–#171, #173)
- [x] A  In-app sign-up (#172) and Light / Dark / Device theme (#174)
- [x] U  `npm i -D @resvg/resvg-js` (then the icon task was built)
- [ ] U  Standalone APK when wanted (COMMANDS §9)
- [ ] U  `npm run prebuild:clean` + rebuild: `app.json` permission texts changed (U25)
- [ ] U  On device: check the audit-2 fixes, sign-up and theme (ISSUES #15)

## Ten chat features (2027-01-01, docs/plans/CHAT_FEATURES_PLAN.md)
- [x] A  Step 1: Groundwork: one place decides what a note means (`commands/resolve.ts`), one shared AI runner (`llm/ask.ts`), and unit tests (`npm test`) (`feat/note-pipeline`)
- [x] A  Step 2: Totals under the newest expense reply: "Today ₨ 850 · ₨ 4,200 left this month" (`feat/useful-replies`)
- [x] A  Step 3: The category is a chip on each expense line in the chat: tap it to change it in place (`feat/quick-category`)
- [x] A  Step 4: When an amount is missing the reply asks "How much for medicine?" and the next message answers it (`feat/ask-missing-amount`)
- [x] A  Step 5: One-tap buttons above the text box for things logged at least 3 times in the last 60 days with the same price and source (up to 5) (`feat/quick-buttons`)
- [x] A  Step 6: Questions in the chat: totals, counts, daily average, biggest, latest, loan balances and budget left, in English, Urdu or Roman Urdu (`feat/ask-questions`)
- [x] A  Step 7: Correct or delete an entry by message ("make the last one 250", "delete the petrol one") (`feat/edit-by-talking`)
- [x] A  Step 8: A summary in the chat every Sunday at 8 pm: spent, biggest category, change from the week before, and money in (`feat/weekly-summary`)
- [x] A  Step 9: Repeating entries (rent, internet), weekly or monthly, from Profile or "Repeat this entry" on any entry (`feat/repeating-entries`)
- [x] A  Step 10: Committee tracker in Profile: paid 5 of 12, left to pay, next instalment and payout (the month can be added later) (`feat/committee-tracker`)
- [x] A  Step 11: Activity → Export: the list as shown, or everything, as a CSV for Excel (Urdu kept, formula-like text made safe) through the share menu (`feat/export-csv`)
- [ ] U  Rebuild the app (`npm run apk`, COMMANDS §9): step 11 added a native package
- [ ] U  On device: try all eleven steps (ISSUES #32)
- [ ] U  Optional: put a Groq key in `.env` and run `npm run eval` to check the question and edit prompts
- [x] A  Warn when the phone is full and keep unsaved notes in memory (`fix/storage-full`)
- [ ] U  On device: try it with a nearly full phone (ISSUES #35)
