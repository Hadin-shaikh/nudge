# Nudge Chrome Extension — Pre-Ship Audit Report

**Date:** 2026-11-28  
**Branch audited:** `main` (working tree has uncommitted changes from prior feature steps)  
**Ship Verdict:** **NO-GO** (Critical App Check production blocker, Chrome Web Store Aug 2026 disclosure/consent gap, and multiple High/Medium functional & accessibility issues)

---

## Phase 0: Urgent Blockers (Verified Against Official Docs & Code)

| ID | Blocker | Evidence | Impact | Fix & Effort |
|---|---|---|---|---|
| **P0-1** | **App Check missing in `--release` builds** | `src/ai/firebase.js:68-96`, `scripts/build.mjs:9-23` | `npm run build:release` stubs `APPCHECK_DEBUG_TOKEN = undefined`, so `ensureAppCheck()` returns without initializing any App Check provider (`if (!debugToken) return;`). Firebase enforced App Check for AI Logic on 2 Nov 2026; **every cloud Gemini request in a release build will be blocked**. Conversely, `npm run build` bundles `local-secrets.js` (`APPCHECK_DEBUG_TOKEN`) into `extension/background.js`. | **Fix:** Do NOT ship `local-secrets.js` or `exchangeDebugToken`. Route cloud AI calls through a lightweight Firebase Cloud Function / backend proxy authenticated by Firebase Auth or Extension ID + App Check, OR use a Chrome-compatible attestation flow. **Effort:** L |
| **P0-2** | **Model string hardcoded + unsupported sampling param** | `src/ai/firebase.js:106,112` (`gemini-3.5-flash-lite` via `GoogleAIBackend()`), `src/ai/index.js:181,200,232,243,304,322,468,483,666,688` (`temperature`) | Code was updated from `gemini-2.5-flash` to `gemini-3.5-flash-lite` on `GoogleAIBackend`, but the model string is hardcoded (cannot be changed without a CWS review cycle) and `temperature` is passed across 10 `generationConfig` calls. | **Fix:** Move the model name to Firebase Remote Config or a backend proxy/prompt template, and audit/remove `temperature` where newer Gemini 3.x / on-device configs reject or ignore it. **Effort:** M |
| **P0-3** | **Google Sign-In OAuth2 / Authorized Extension ID** | `src/options/options.js:1346-1377`, `manifest.json:14-17` | Uses `chrome.identity.launchWebAuthFlow` + `signInWithCredential` (MV3-compliant, no `signInWithPopup` or remote script). However, `manifest.json` has a hardcoded `oauth2.client_id`, no `"key"` field pinning the extension ID during dev/store transition, and no `getRedirectURL()` match verification in Firebase Auth. | **Fix:** Verify `https://<extension-id>.chromiumapp.org/` is registered as an authorized redirect URI in Google Cloud Console & Firebase Auth, and test interactive sign-in with the published Store extension ID. **Effort:** S |
| **P0-4** | **On-device AI (`PREFER_ON_DEVICE`) language coverage & download gesture** | `src/ai/index.js:195-208`, `src/ai/firebase.js:104-107`, Chrome Prompt API docs (`en`, `ja`, `es`, `de`, `fr`) | `en`, `ja`, `es`, `de`, and `fr` are officially accepted by Chrome's Prompt API (`LanguageModel.create` `expectedInputs`/`expectedOutputs`); the other 11 target languages (`it`, `ko`, `zh`, `pt`, `ar`, `hi`, `ru`, `tr`, `nl`, `el`, `sa`) rely on Cloud fallback or unoptimized weights. Furthermore, `PREFER_ON_DEVICE` runs inside the service worker without checking `LanguageModel.availability()` or handling `downloadable` user-gesture requirements. | **Fix:** Gate on-device calls by supported language + availability check, surface explicit download/fallback UI in Options, and ensure Cloud fallback works cleanly. **Effort:** M |

---

## Critical Findings

| ID | Title | Evidence | Impact | Fix & Effort |
|---|---|---|---|---|
| **CRIT-01** | **App Check uninitialized in release builds** (same as P0-1) | `src/ai/firebase.js:85` | Cloud AI fails 100% in production once published. | Backend proxy or production App Check provider. **Effort:** L |
| **CRIT-02** | **Missing CWS Aug 2026 in-extension prominent disclosure & consent** | `src/options/index.html`, `src/content/index.js:1074-1165` | From 1 Aug 2026, Chrome Web Store requires prominent in-extension disclosure & explicit user consent **before** page text is extracted and sent to Cloud Gemini / `translate.googleapis.com`. Currently `content/index.js` scans and sends page text automatically on install. | Add an explicit first-run consent gate in Options/Popup before enabling page scanning; store `consentGranted: true` in `chrome.storage.sync`. **Effort:** M |
| **CRIT-03** | **No way to delete user account or clear all cloud/local data** | `src/options/options.js:1324-1412` | Store & privacy rules require in-product data/account deletion. `deleteUser()` and Firestore document deletion are absent. | Add "Delete Account & Data" button calling `deleteDoc` + `deleteUser` + `chrome.storage.local.clear()` / `sync.clear()`. **Effort:** M |

---

## High Findings

| ID | Title | Evidence | Impact | Fix & Effort |
|---|---|---|---|---|
| **HIGH-01** | **7.48 MB of unused image assets shipped in `extension/assets/`** | `audit/unused-assets.html` (50 files in `src/assets/`, including `ref-1..31`, `hero-artboard.jpg`, `mascot-read-hq.png`, `intro-artwork.webp`, plus 8 duplicate groups) | Bloats extension ZIP size by ~7.5 MB, slowing install and review. | Delete approved IDs (`DEL-01`..`DEL-50`) via `_quarantine/` after Stop Gate A. **Effort:** S |
| **HIGH-02** | **Unused duplicate `src/dashboard/*` entrypoint bundled into `extension/`** | `scripts/build.mjs:67-82`, `manifest.json` (`options_page: "options/index.html"`) | `dashboard.html/css/js` are built and shipped in `extension/` even though `manifest.json` never references them. | Remove `dashboard` entry from `build.mjs` and delete `src/dashboard/` after approval. **Effort:** S |
| **HIGH-03** | **Missing RTL (`dir="rtl"`) support for Arabic** (S3) | `src/options/options.js`, `src/content/index.js` (`dir="rtl"` count = 0) | Arabic example sentences and translations render left-aligned with misordered punctuation. | Set `dir="rtl"` and `lang="ar"` on Arabic translation/example elements and `dir="auto"` on inputs. **Effort:** S |
| **HIGH-04** | **Greek (`el`) missing from `SPEECH_LANG_MAP`** | `src/shared/speech.js:7-22` (`el` absent) | `canSpeakLanguage("el")` always returns `false`; Speak never appears for Greek even when the OS has `el-GR` voices. | Add `el: "el-GR"` to `SPEECH_LANG_MAP`. **Effort:** S |
| **HIGH-05** | **Highlighting & Practice AI tests `NOT TESTED` offline; unofficial `translate.googleapis.com` fallback** | `npx playwright test` Tests C, D, E, F (`Failed to fetch (AI/error)` in offline sandbox); `src/ai/index.js:331` (`translate.googleapis.com/translate_a/single`) | Offline sandbox prevented live AI tests (`NOT TESTED`); additionally, `translateSelection()` falls back to the unofficial, unauthenticated `translate.googleapis.com/translate_a/single` (`client=gtx`) endpoint, which must be disclosed in privacy notices and replaced with Firebase AI Logic. | **Fix:** Remove `translate.googleapis.com` fallback, route through Firebase AI Logic, add explicit offline/retry UI, and run live online E2E tests. **Effort:** M |
| **HIGH-06** | **Unauthenticated/oversized Firestore rules not verifiable in repo** | No `firestore.rules` file in repo; `saveUserCloudData` writes arbitrary `savedCards` array to `users/{uid}` | Cannot prove cross-user isolation or document size limits are enforced server-side. | Add `firestore.rules` to repo and test with Firebase Emulator (`request.auth.uid == userId`, schema/size limits). **Effort:** M |

---

## Medium Findings

| ID | Title | Evidence | Impact | Fix & Effort |
|---|---|---|---|---|
| **MED-01** | **WCAG AA contrast failure on `--muted` text** (S11) | `src/options/options.css:9` (`--muted: #8d7d7b`) | Measured contrast is **3.86:1** on `--paper` (`#fffdf9`) and **3.62:1** on `--cream` (`#faf5ef`), failing WCAG AA 4.5:1 for `10px–13.5px` helper text. | Darken `--muted` to `#6b5957` (~5.6:1 on `#fffdf9`). **Effort:** S |
| **MED-02** | **Mismatch between preview text and hidden Speak button** (S1) | `src/options/index.html:378`, `src/options/options.js:703` | Text promises `"Try Speak, Save, and Explain more"`, but `Speak` disappears silently when no voice exists (e.g. Arabic/Sanskrit/headless). | Render disabled `Speak` button with tooltip `"Voice unavailable in this browser"` or update copy dynamically. **Effort:** S |
| **MED-03** | **Daily highlight counter resets using UTC date instead of local timezone** | `src/shared/storage.js:154` (`new Date().toISOString().slice(0, 10)`) | In `Asia/Kolkata` (UTC+5:30), counter resets at 05:30 AM local time instead of midnight. | Use local `YYYY-MM-DD` (`toLocaleDateString('en-CA')` or local `getFullYear/Month/Date`). **Effort:** S |
| **MED-04** | **`Intermediate` / `Advanced` highlight limits overlap at 75** | `src/shared/storage.js:12-13` (`Intermediate: max 75`, `Advanced: min 75`) | Boundary value `75` is valid in both tiers; also `max-per-day` lacks a visible range hint `(1–1000)` (S7). | Set `Advanced.min = 76` and add `(1–1000)` hint to `#max-per-day`. **Effort:** S |
| **MED-05** | **Preferences autosave vs manual `"Save settings"` confusion & `"Saved"` pill** (S6) | `src/options/options.js:1098-1114`, `src/options/options.css:1904` | Language/level/focus autosave immediately, while `highlightsPerPage`/`maxPerDay` require `"Save settings"`; `#save-status` shows `"Saved"` permanently at `0.75` opacity. | Autosave numeric inputs on blur/change or mark unsaved state clearly; hide `#save-status` until a save occurs. **Effort:** S |
| **MED-06** | **`"Use saved word"` chip clickable when 0 words saved** (S5) & **Practice Translate instruction** (S4) | `src/options/index.html:502-507`, `src/options/options.js:784-791` | Chip is enabled with 0 saved words and only errors after click; Translate mode lacks a clear target-language instruction. | Disable `#test-saved-chip` when `savedCardsCount === 0` with helper text, and show mode-specific instruction naming the target language. **Effort:** S |
| **MED-07** | **Shadow DOM hover card uses `open` shadow root** | `src/content/index.js` (`attachShadow({ mode: "open" })`) | Host page scripts can inspect/click inside an `open` shadow root and trigger Save or cloud calls with synthetic events. | Switch to `mode: "closed"`. **Effort:** S |
| **MED-08** | **Account tab missing password reset, privacy link, and plain-language copy** (S9) | `src/options/index.html:570`, `src/options/options.js` | Copy says `"Firestore"` (developer jargon); no `sendPasswordResetEmail` or privacy policy link. | Replace `"Firestore"` with `"your Nudge account"`, add password reset & privacy policy link. **Effort:** S |

---

## Low Findings & Confirmations

| ID | Title | Evidence | Impact | Fix & Effort |
|---|---|---|---|---|
| **LOW-01** | **`WIZARD_META[0]` says `"14 languages"` instead of `15`** | `src/options/options.js:267` | Copy mismatch with 15-language grid. | Update text to `"15 languages"`. **Effort:** S |
| **LOW-02** | **`"Switch language"` button on Preferences tab is a no-op** (S12) | `src/options/options.js:1022` | Clicking `"Switch language"` while on `tab-settings` does nothing visible. | Hide `#dash-switch-lang-btn` when `tabId === "settings"`. **Effort:** S |
| **LOW-03** | **Unused AI stub files & root stray artifacts** | `src/ai/mock.js`, `src/ai/test-prompt.js`, root `icon-*.png`, `audit-raw.json`, `audit-report.md`, `scripts/generate-audit-report.mjs` | Clutters repository root and `src/ai/`. | Quarantine/delete after Stop Gate A approval. **Effort:** S |
| **LOW-04** | **Open/bundled `@fontsource/shippori-mincho` adds ~650 KB across `options.css` + `popup.css`** | `extension/options/options.css` (`346 KB`), `extension/popup/popup.css` (`303 KB`), 488 `url()` subset chunks | Large CSS footprint; verify Apache/OFL font license attribution (`OFL-1.1` for Shippori Mincho). | Subset to used scripts or document `OFL-1.1` in `THIRD_PARTY_NOTICES`. **Effort:** S |

---

## Screenshot Issues Confirmation Table (`S1`–`S12`)

| ID | Status | Confirmed Evidence |
|---|---|---|
| **S1** | **FAIL** | `index.html:378` says `"Speak, Save, and Explain more"`; `options.js:703` omits `Speak` when `canSpeakLanguage()` is false. |
| **S2** | **FAIL** | `options.css:1925` `min-height: clamp(240px, 24vw, 290px)` + `heritagePanY` (`25%–75%`) with `cover` crops top/bottom on narrow/tall viewports, AND `src/assets/heritage/arabic.jpg` is only **289×265 px** (`39,132 B`), causing upscaling softness across a ~1020px banner. |
| **S3** | **FAIL** | Zero `dir="rtl"` or `dir="auto"` attributes in `src/options/index.html` or `src/options/options.js`. |
| **S4** | **FAIL** | `index.html:503-516` shows Translate mode without a target-language instruction line. |
| **S5** | **FAIL** | `index.html:507` `#test-saved-chip` stays enabled when `savedCardsCount === 0`. |
| **S6** | **FAIL** | `options.js:1098-1114` mixes autosave and manual save; `options.css:1904` leaves `"Saved"` pill visible at rest. |
| **S7** | **FAIL** | `index.html:480` shows `(1–25)` on Highlights/page; `index.html:485` omits range hint on Max/day (`1–1000`). |
| **S8** | **NOT TESTED** | CSS shows `.nav-btn` transition (`0.16s`); live screenshot pixel inspection of stuck hover requires interactive browser session. |
| **S9** | **FAIL** | `index.html:570` mentions `"Firestore"`; no password reset (`sendPasswordResetEmail`), no account deletion (`deleteUser`), no privacy link. |
| **S10** | **FAIL** | `index.html:356-367` shows static `rhythm-status: "Ready to read"` instead of real daily explored count (`getDailyHighlightCount()`). |
| **S11** | **FAIL** | `--muted` (`#8d7d7b`) measured **3.86:1** on `#fffdf9` and **3.62:1** on `#faf5ef` (below WCAG AA 4.5:1). |
| **S12** | **FAIL** | `options.js:1022` `#dash-switch-lang-btn` stays visible on `tab-settings` and performs a no-op. |

---

## Phase 1 Deletion Table (STOP GATE A — Awaiting Approval)

| ID | Path | Size | Evidence | Risk |
|---|---|---|---|---|
| **DEL-ASSETS-50** | 50 unused files in `src/assets/` (`ref-1..31`, `hero-*`, `mascot-*`, `fumi-*`, `lang-*`, `sakura-branch.png`, `landing/intro-*`) — full list in [unused-assets.html](file:///c:/Users/Hadin/Downloads/nudge1/audit/unused-assets.html) | 7.48 MB | Zero references in `manifest.json`, `src/options/`, `src/popup/`, `src/content/`, `src/background/`, `src/shared/`, `src/ai/` | Low (quarantine first, rebuild & test) |
| **DEL-CODE-01** | `src/dashboard/` (`dashboard.html`, `dashboard.css`, `dashboard.js`) + `build.mjs` dashboard entry | 81.6 KB | Not referenced by `manifest.json` (`options_page` is `options/index.html`) | Low |
| **DEL-CODE-02** | `src/ai/mock.js`, `src/ai/test-prompt.js` | 1.1 KB | Day-1 stub & manual scratch script; zero imports in `src/` | Low |
| **DEL-ROOT-01** | `icon-16.png`, `icon-32.png`, `icon-48.png`, `icon-128.png` (root) | ~20 KB | Duplicates of `src/assets/icon-*.png` | Low |
| **DEL-ROOT-02** | `audit-raw.json`, `audit-report.md`, `scripts/generate-audit-report.mjs` | ~30 KB | Leftover prior audit scratch files outside `audit/` | Low |

---

## Unfinished Audit Scope (Phases 3, 4 & 6 — `NOT TESTED` Yet)

- **Phase 3 (Security & Privacy):** Live XSS/HTML payload injection on webpage DOM; prompt-injection adversarial page testing; `chrome.runtime.onMessage` sender/payload fuzzing; Firebase Emulator `firestore.rules` testing; Google Cloud API key restriction check; sign-out & account-switching leak test.
- **Phase 4 (Break Every Function):** Live online testing of highlighting, hover card, Explain more, selection translate, Practice AI (`Tests C, D, E, F` were offline `NOT TESTED`); huge/infinite-scroll/SPA/iframe/`contenteditable` stress tests; 80-entry cache eviction & concurrent write tests; midnight local-time (`Asia/Kolkata`) & clock-change tests; all 15 languages × 3 levels × 4 focus modes native-speaker quality matrix.
- **Phase 6 (Performance & Reliability):** Injected script CPU/TTI cost across 10 real websites; `#bannerFx` canvas CPU usage in active vs hidden tabs; long-session memory leak profiling; live AI latency & calls-per-page measurement.

---

## Phase 8: Feature Suggestions (Propose Only)

1. **Pause on this site for 1 hour** — Timed domain snooze stored with expiry timestamp in `chrome.storage.local`; fits in Popup status card & hover card `"Not on this site"`. **Effort:** S | **Risk:** Low.
2. **"I already know this"** — Adds phrase to a per-language `knownWords` exclusion set in `storage.js` and skips it in `highlightCards()` / AI prompt; fits as a button on the hover card. **Effort:** S | **Risk:** Low.
3. **Export saved words (CSV / Anki TSV)** — Client-side Blob download from `Saved words` tab. **Effort:** S | **Risk:** Low.
4. **Simple review of saved words inside Practice** — Flashcard flip/recall mode using `getSavedCards()` that works 100% offline. **Effort:** M | **Risk:** Low.
5. **Real "used today" count in Reading Rhythm** — Wire `#rhythm-status` to `getDailyHighlightCount()` / `maxPerDay` (`e.g. 12 / 200 today`). **Effort:** S | **Risk:** Low.
6. **Undo delete & search in Saved words** — Search input + 5s undo toast when removing a saved word. **Effort:** S | **Risk:** Low.
7. **Clear AI error with Retry** — Inline error card with one-click Retry button when `getCards` or `evaluateTestAnswer` fails. **Effort:** S | **Risk:** Low.
