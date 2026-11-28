# Nudge — Pre-Ship Test Matrix

Status values: `PASS`, `FAIL`, `NOT TESTED` (with reason), `NEEDS ME` (requires user credentials/console/browser action).

| Area | Feature / Function | Test / Evidence | Status | Notes |
|---|---|---|---|---|
| **Build & Packaging** | `npm run build` & `npm run build:release` | Ran both commands; exit code `0` | **PASS** | `dist/` and `extension/` built cleanly |
| **Unit Tests** | `normalizeDomain`, `isEnglishText`, `stripMarkdownFences`, `parseAndValidateCards`, `makeCacheKey` | `npm test` (6/6 passed) + `audit/audit-checks.test.mjs` (6/6 passed) | **PASS** | All 12 unit tests passed |
| **Dependency Security** | `npm audit --omit=dev` | `ENOTFOUND registry.npmjs.org` in offline sandbox | **NOT TESTED** | Offline sandbox blocks npm registry |
| **Phase 0: App Check** | Production Cloud AI without `local-secrets.js` | Inspected `src/ai/firebase.js:68-96` + `scripts/build.mjs:9-23` | **FAIL** | `--release` sets `APPCHECK_DEBUG_TOKEN = undefined`; no App Check token is sent |
| **Phase 0: Model** | `gemini-3.5-flash-lite` + `GoogleAIBackend` | Inspected `src/ai/firebase.js:101-114` | **FAIL** | Model updated to `3.5-flash-lite`, but hardcoded & uses `temperature` |
| **Phase 0: On-Device AI** | Prompt API across all 15 languages | Chrome docs (`en`, `ja`, `es`, `de`, `fr` accepted) + `src/ai/index.js` | **NOT TESTED** | No hardware Gemini Nano in headless sandbox |
| **Phase 0: Google Sign-In** | `chrome.identity.launchWebAuthFlow` + `signInWithCredential` | `src/options/options.js:1346-1377` | **NEEDS ME** | Requires live OAuth2 client ID + published extension ID redirect URI |
| **E2E: Service Worker & Manifest** | Manifest MV3, icons, storage health | `tests/e2e/nudge-full.spec.mjs` Test A | **PASS** | Passed in Playwright |
| **E2E: Landing UI & Nav** | Hero, nav routing, quick-select, interactive preview | `tests/e2e/nudge-full.spec.mjs` Test B | **PASS** | Passed in Playwright |
| **E2E: Popup & Options Render** | Popup, Preferences, Account UI render | `tests/e2e/nudge-full.spec.mjs` Test G | **PASS** | Passed in Playwright |
| **E2E: Highlighting & Hover Card** | Live webpage highlighting, Explain more, selection translate | `tests/e2e/nudge-full.spec.mjs` Tests C, D, E | **NOT TESTED** | Offline sandbox blocked `firebasevertexai.googleapis.com` (`Failed to fetch`) |
| **E2E: Practice Test AI** | Prompt generation, grading rubric, Save fix | `tests/e2e/nudge-full.spec.mjs` Test F | **NOT TESTED** | Offline sandbox blocked `firebasevertexai.googleapis.com` (`Failed to fetch`) |
| **Speech** | `SPEECH_LANG_MAP` coverage (15 languages) | `audit/audit-checks.test.mjs` | **FAIL** | Greek (`el`) missing from `SPEECH_LANG_MAP` |
| **Accessibility** | WCAG AA contrast (`--muted` on `--paper` / `--cream`) | Computed contrast ratios (`3.86:1` / `3.62:1`) | **FAIL** | Below 4.5:1 AA threshold |
| **Accessibility** | Arabic RTL (`dir="rtl"`) | Static scan of `options/` & `content/` | **FAIL** | 0 `dir="rtl"` / `dir="auto"` attributes |
| **Security: XSS** | `innerHTML` / `eval` sinks in active code | Static scan of `src/` | **PASS** | Active code only uses `innerHTML = ""` to clear; text uses `.textContent` |
| **Security: Shadow DOM** | Host page isolation | `src/content/index.js` | **FAIL** | Uses `mode: "open"` shadow root |
| **Privacy & CWS Aug 2026** | Prominent in-extension disclosure & consent before scanning | `src/content/index.js`, `src/options/index.html` | **FAIL** | No consent prompt before sending page text |
| **Auth & Firestore** | Security rules, password reset, account deletion | `src/options/options.js` + repo scan | **FAIL** | No `firestore.rules`, no `sendPasswordResetEmail`, no `deleteUser` |
