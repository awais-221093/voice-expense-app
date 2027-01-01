# Open issues

Status: **open** · **blocked (user)** · **verify (device)** · **closed**. Close items by moving them to the bottom with the fix.

| # | Status | Issue | Next step |
|---|---|---|---|
| 3 | verify (device) | Continuous mode on Android: unclear whether each final result is a segment or the full text so far. `mergeSegment` handles both, but check for doubled words. | Speak two sentences with a pause in hold mode. |
| 4 | verify (device) | Exact error when the offline model is missing (assumed `language-not-supported`); readiness pre-check should catch it first. | Remove the Urdu model and try Urdu. |
| 5 | verify | Default model `openai/gpt-oss-20b` on both providers, and OpenRouter's `reasoning` parameter. | `npm run eval`; switch model in Settings if needed. |
| 7 | open | Firestore rules have no emulator tests yet (Phase 6). | Add `@firebase/rules-unit-testing` tests. |
| 9 | open | Home list shows the latest 100 entries; open commands are capped at 50. Full history is the dashboard's job. | Revisit if needed. |
| 10 | verify (device) | Talking-coin icon, splash and sign-in logo generated (`npm run icons`). Splash `imageWidth` 200 dp chosen from the 288 dp canvas / 192 dp crop. | After `prebuild:clean` + rebuild: check the launcher icon (circle, squircle, themed) and the cold-start splash. |
| 15 | verify (device) | UX audit 2 fixes (#159–#174): app lock with the screen lock removed (U29), `service-not-allowed` → service screen (U19), online-recognition switch on the setup screen (U20), sign-up / password reset, theme switch without a flash. | Follow each PR's Verify step. |
| 12 | open | npm 12 blocked postinstall scripts for `@firebase/util`, `protobufjs` (web Firebase SDK, not used on Android) and `esbuild` (tsx still works). | Only act if a build or `npm run eval` fails: `npm install-scripts approve <pkg>`. |
| 13 | verify (device) | Hold-to-talk on the tab-bar mic: the 64 dp button is smaller than the old 112 dp one. hitSlop raised 8 → 14 dp (UX U6). | Try it one-handed; enlarge the circle if presses still miss. |
| 14 | open | Activity/Insights load a whole month per query (no pagination). Fine for personal volume (hundreds of entries). | Revisit only if months get very large. |
| 16 | verify (device) | formatPKR spacing: `₨` now has a space before the number. | Check all amounts show `₨ 1,250` with space. |
| 17 | verify (device) | TypeNoteSheet hides behind keyboard on Android. `behavior="padding"` + safe-area inset. | Open "Type a note" with keyboard up. |
| 18 | verify (device) | EditEntrySheet Delete button hidden behind Android nav bar. Added safe-area bottom padding. | Edit entry → scroll to bottom → Delete visible. |
| 19 | verify (device) | Save button too big in EditEntrySheet header. Reduced to `minHeight: 36`. | Open edit entry → Save button proportional to title. |
| 20 | verify (device) | "found duplicate keys" on Home render. `useCollection` now uses Firestore doc ID as `id`. | Check console for the warning on Home. |
| 21 | verify (device) | STT "client side error" on mic release. Errors during intentional stop are now ignored. | Record → release → transcript should process. |
| 22 | verify (device) | Mic permission dialog on first login. Deferred to first mic press. | Log in as new user → no immediate permission screen. |
| 23 | closed | STT transcription errors not corrected by LLM (e.g. "celery" instead of "salary"). | Fixed in prompt v3: added explicit STT guidance, low-confidence flagging, and default source rule. |
| 24 | closed | Three simultaneous loaders (mic icon + toast + Needs Attention card) while processing. | Mic shows icon instead of spinner during understanding; Needs Attention hides the toast-watched command. |
| 25 | closed | Default source missing for expenses; meaningless STT items not flagged. | Prompt v3: default source is "salary"; schema normaliser enforces it; low-confidence items flagged for review. |
| 26 | verify (device) | A clean checkout couldn't build: `assets/images/logo.png` (sign-in) was never committed. `datetimepicker` and `react-native-svg` were used but missing from `package.json`, so they were not linked into the APK. Both fixed 2027-01-01. | `npm run prebuild:clean` + rebuild, then open an entry (date picker) and Insights (pie chart). |
| 27 | verify (device) | Chat screen (DECISIONS #31–#33): keyboard never covers the input, hold-to-talk with the smaller 48 dp mic, live transcript in the text box, retry / manual entry on a failed reply, old notes load on scroll-up. Supersedes #13 (tab-bar mic) and #17, #18 (bottom sheets). | Follow the PR's Verify steps on the phone. |
| 28 | closed | API keys screen crashed on open: it used the recorder context outside its provider. | Toasts are a store now (`src/lib/toast.ts`), usable from any screen. |
| 29 | deferred | Release APKs use the public debug key (audit S1). The app isn't going to a store for now (user, 2027-01-01), so no keystore is needed. | Do `COMMANDS.md` §10 before sharing the APK or publishing. |
| 30 | verify (device) | Audit 2 changes need a release build and a run on the phone: resource shrinking, blocked permissions, no backup, screen privacy, salary entry, AI insights. Settings were checked by introspection only; no APK was built. | `npm run apk`, `npm run apk:install`, then each PR's Verify step (#199–#205). |
| 31 | open (user) | Salaries confirmed before 2027-01-01 were rejected by the rules (audit D1), so they are missing from Activity. | Send e.g. "got 50000 salary for december" in Chat for the missing months. |
| 32 | verify (device) | Ten chat features (2027-01-01) are covered by unit tests only; nothing has run on a phone, and the question / edit prompts haven't been checked against a real AI (no key in `.env`). | Add `GROQ_API_KEY` to `.env` and run `npm run eval`; follow each PR's Verify step on the phone. |
| 33 | verify (device) | Removing a category's spending limit came back a moment later: the save merged into the stored limits instead of replacing them. Fixed 2027-01-01. | Profile → Spending limits: remove one, leave the screen, come back. |
| 35 | verify (device) | Full phone (2027-01-01): the warning, notes waiting in memory, and saving them afterwards are covered by unit tests only. Data arriving from the server is still written by Firestore itself, so a phone with no space left at all may still have problems. | Fill the phone until less than 200 MB, then less than 20 MB, is free. |

## Closed
| # | Issue | Resolution |
|---|---|---|
| 34 | A failed write of the debug log on a full phone was not caught | 2027-01-01: the log is written only when there is space, otherwise it stays in memory. Notes and changes had a bigger problem (a full phone can crash Firestore) and now wait in memory too (DECISIONS #43). |
| 1 | Code never typechecked/linted | 2026-11-13: packages installed; `npm run typecheck`, `npx expo lint`, `npx expo-doctor` (20/20) all pass. |
| 2 | expo-speech-recognition SDK 58 support | Installed 58.0.1 via `npx expo install`. |
| 11 | Releasing the mic before the first readiness check finished opened the setup screen | 2026-11-21: the mic re-checks readiness on press when the cache says not ready (AUDIT C2). |
| 6 | No git remote, so PRs could not be opened | Remote `awais-221093/voice-expense-app` exists; PRs are created and merged with `gh` (AUDIT C8). |
| 8 | Hold-to-talk with TalkBack needs double-tap-and-hold | 2026-11-21: the first-run permission screen explains double-tap-and-hold and the Tap to talk alternative (UX U3). |
