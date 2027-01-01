# Code audit — broken code, compile-time and runtime errors

Audited 2026-11-21 on `staging` @ `b1d8cf7`. Scope: every file in `src/`, `scripts/`, `firebase/`,
`app.json`, `eas.json`. No product requirement is changed by any proposed fix.

## Baseline checks
| Check | Result |
|---|---|
| `npm run typecheck` (app + eval script) | ✓ clean |
| `npx expo lint` | ✓ clean |
| `npx expo export --platform android` | ✓ bundle builds (5.3 MB) |
| `npx expo-doctor` | ✗ 1 check: 5 Expo packages one patch behind (see C9) |
| Secrets in git history (`google-services.json`, `.env`, key patterns) | ✓ none found |
| Firestore rules vs. every write in `repo.ts` files | ✓ consistent |
| Composite indexes vs. every query | ✓ consistent |

**No compile-time errors.** The findings below are runtime bugs found by reading the code;
none of them were reproduced on a device yet (no device run has happened so far).

## Findings
Severity: **high** = loses data or breaks a core flow · **medium** = wrong behaviour in a realistic case ·
**low** = robustness / hygiene. Status: open · confirmed · fixed (PR).

| # | Sev | Where | Problem | Proposed fix | Status |
|---|---|---|---|---|---|
| C1 | high | `src/features/recording/RecorderProvider.tsx:109`, `src/components/MicButton.tsx:40` | In hold mode, pressing the mic again while the previous recording is still `stopping` calls `recorder.start()` again. That resets the recorder's refs, so the first recording's late `end` event sees the *new* (empty) session: the first transcript is lost and the new session can end up `idle` while the recogniser runs. | Ignore `start()` unless `phase === 'idle'`. | fixed (`fix/recorder-restart-guard`) |
| C2 | high | `RecorderProvider.tsx:62-70, 110` | Speech readiness is checked only on mount and on app foreground. After the user fixes the problem on the setup screen ("Allow microphone", "Try again" succeeds → `router.back()`), the cached result can still be "not ready", so the next mic press opens the setup screen again. The same stale cache causes ISSUES #11 (first press before the check finished opens setup). | When the cache says not ready, run a fresh check on press. Start recording if it now passes; open setup only if it still fails. | fixed (`fix/speech-readiness-refresh`) |
| C3 | medium | `src/app/speech-setup.tsx:70` | "Open settings" calls `router.replace('/profile')` from the modal. That replaces the modal with a second `(tabs)` navigator on the root stack: a second `RecorderProvider` and recogniser listener, and Back returns to another copy of the tabs. | `router.dismissTo('/profile')`. | fixed (`fix/speech-setup-navigation`) |
| C4 | medium | `src/app/(tabs)/profile.tsx:126-131, 201` | The model field copies `settings.llmModels[p]` into state once, on mount. If Profile mounts before the settings snapshot arrives, or the model changes elsewhere, the field shows a stale value, and focusing then leaving it saves that stale value over the real model. | Remount the field when the stored value changes (`key={value}`). | fixed (`fix/profile-model-input`) |
| C5 | medium | `RecorderProvider.tsx:65`, `speech-setup.tsx:41-50`, `profile.tsx:30,124`, `EditEntrySheet.tsx:67-71` | Several promises have no rejection handler: the readiness check, setup-screen retry, `installedLocales`, `setKey` (SecureStore), "Show what I said" (`getDoc`, which fails offline when the command isn't cached). These cause red-box errors in dev and silent failures in release. | Catch and log via `log` / show a short status; "Show what I said" falls back to "(not available offline)". | fixed (`fix/unhandled-rejections`); `installedLocales` already caught its own errors |
| C6 | low | `src/features/commands/queue.ts:70-72` | `run()` returns early while a run is in progress, and that request is dropped. In practice a later snapshot usually re-triggers it, but that's timing-dependent: a command spoken while another is being processed can wait until the next foreground or network change. | Remember "run requested while running" and run once more in `finally`. | fixed (`fix/queue-rerun`) |
| C7 | low | `src/app/debug.tsx:10`, `src/lib/debugLog.ts:1` | Comments say "long-press the gear", but the gear is gone; the debug log opens with a long press on the Profile avatar. | Fix the comments. | fixed (`docs/audit-hygiene`) |
| C8 | low | `docs/ISSUES.md` #6 | Says "no git remote, PRs can't be opened". The remote exists and PRs work. | Close the issue. | fixed (`docs/audit-hygiene`) |
| C9 | low | `package.json` | `expo-doctor`: `expo`, `expo-dev-client`, `expo-router` (+2) are one patch behind SDK 58's expected versions. | **User command:** `npx expo install --fix` (added to COMMANDS.md). | fixed (`chore/expo-patch-updates`); rebuild the dev build |
| C10 | low | `docs/PR_LOG.md`, `docs/pr-log/*.md` (77 files) | PRs #24–#100 only added "housekeeping log" files. Nothing reads them; they're filler that buries real history. | Delete the files in one `chore/` PR. History isn't rewritten. **Needs your OK.** | fixed (`chore/remove-housekeeping-log`) |

## Checked and fine (no action)
- Processing queue: no double processing (in-flight ref + `handled` map + deterministic entry ids), offline doesn't burn attempts, and backoff matches the plan (30 s / 2 min / 10 min / 1 h, give up after 5 attempts).
- LLM client: error classification (401/403 fatal, 429/408/5xx transient, Groq `json_validate_failed` as invalid JSON, OpenRouter HTTP-200 errors), timeout via `AbortController`, and fallback order all match plan §3.2 / §4.
- Settings first run writes defaults only after the server confirms the doc is missing, so an offline cache can't overwrite real settings.
- `useCollection` keys snapshots by query key, so switching months never shows the old month's data.
- Totals use `spentAt` and count only `expense` entries (plan §6.1), and the Home month total uses the full month query, not the 100-entry list.

---

# Audit 2 — bugs and APK security (2027-01-01)

Scope: all of `src/`, `app.json`, plugins, the generated `android/` project. The user asked for this
audit **and** its fixes without a confirmation round, with the focus on decoding / reverse engineering
the APK and no backend work. Found by reading the code; nothing was reproduced on a device.

## Findings
| # | Sev | Where | Problem | Fix | Status |
|---|---|---|---|---|---|
| D1 | high | `entries/repo.ts` `createSalaryEntry` | The salary entry is written with type `income`, which is not in the data model. Firestore rules reject it, so the salary disappears after sync, and Insights crashes while it is in the local cache (`byType["income"]` is undefined). | Use `other` + `inflow` (valid today); Insights tolerates unknown types. | fixed (`fix/salary-entry`) |
| D2 | high | `llm/insightsPrompt.ts`, `ai-insights.tsx` | The AI reply is shown without checking its shape: a reply without `tips` or `points` crashes the screen. 1000 tokens also cuts long replies off. | Validate with zod; allow more tokens; readable errors. | fixed (`fix/ai-replies`) |
| D3 | medium | `settings/store.ts` `startSettingsSync` | Signing in with another account keeps the previous account's salary, budget and lists in memory, and shows them until (or unless) the new account has settings. | Reset to defaults when the account changes. | fixed (`fix/account-and-network-state`) |
| D4 | medium | `llm/providers.ts` `doFetch` | The timeout stops once headers arrive. If the body stalls, the call never ends and the whole note queue hangs. | Keep the timeout until the body is read. | fixed (`fix/ai-replies`) |
| D5 | low | `commands/status.ts` | OpenAI, Anthropic and Gemini problems show raw text ("no openai API key"); only Groq and OpenRouter were named. | Know all five providers. | fixed (`fix/ai-replies`) |
| D6 | low | `lib/network.ts` | On Wi-Fi without internet the queue correctly waits, but the UI says "Understanding…" forever. | Same online rule for the UI as for the queue. | fixed (`fix/account-and-network-state`) |
| S1 | high | `android/app/build.gradle` (generated) | Release APKs are signed with the **public** React Native debug key. Anyone can modify the APK and sign it so that it installs over the real app and reads its data. | Config plugin: sign with a private keystore when one is configured. The user creates the keystore. | fixed (`security/release-signing`) once the user creates the keystore (COMMANDS §10) |
| S2 | medium | `llm/providers.ts` `callGemini` | The Gemini API key is part of the URL, where proxies and logs can record it. | Send it in the `x-goog-api-key` header. | fixed (`security/gemini-key-header`) |
| S3 | medium | `app.json` | `allowBackup` is on: the Firestore cache, sign-in session and debug log can leave the phone through Android backup or transfer. | `allowBackup: false` (data is in Firestore anyway). | fixed (`security/apk-hardening`) |
| S4 | medium | `app.json` | R8 (rename and strip Java/Kotlin) is only on by template default and unused resources are kept. Class names and file names help someone reading the APK. | Turn both on explicitly, hide source file names, strip log calls. | fixed (`security/apk-hardening`) |
| S5 | medium | App lock | With the app lock on, the recent-apps preview and screenshots still show money data. | Block screen capture (`FLAG_SECURE`) while the app lock is on. | fixed (`security/screen-privacy`) |
| S6 | low | `AndroidManifest.xml` (generated) | Release APK asks for "draw over other apps" and old storage permissions it never uses. | `blockedPermissions`. | fixed (`security/apk-hardening`) |

## Accepted (no change)
- **An APK can always be decoded.** Hermes ships bytecode, not source, and R8 renames native code, but a determined person can still read both. So the APK must hold no secrets, and it doesn't: LLM keys are typed by the user and kept in SecureStore (Android Keystore).
- **Firebase config in the APK is public by design.** Access is enforced by sign-in + Firestore rules. Optional: restrict the Android API key to this package and signing certificate (`docs/SETUP.md`).
- **Root / tamper detection, certificate pinning:** easy to bypass or likely to break the app when a provider rotates certificates; not worth it for a personal app.
- **`voiceexpenseapp://record` can be opened by a web page**, which starts a recording visibly in the chat. Needed by the launcher shortcut; the note only goes to the user's own account, and never starts behind the app lock.
- **API keys stay on the phone after sign-out** (they belong to the phone, per the API keys screen). Remove them there before giving the phone away.
- **`npm audit`** lists 21 issues, all in build tools (Metro, `ws`) or the web Firebase SDK that Android doesn't bundle. The suggested fixes downgrade React Native Firebase; wait for upstream updates.
- **Default model names** for Anthropic and Gemini are old; check them on the API keys screen ("Test key") before using those providers.
