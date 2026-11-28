# Nudge — Chrome Web Store Ship Checklist

## What I (Agent) Can Do Once You Approve IDs
- **Quarantine & clean unused assets/files** (`DEL-ASSETS-50`, `DEL-CODE-01`, `DEL-CODE-02`, `DEL-ROOT-01`, `DEL-ROOT-02`) into `_quarantine/`, rebuild, and verify.
- **Fix code-level High/Medium/Low bugs** once approved by ID:
  - Add CWS Aug 2026 in-extension data disclosure & consent gate (`CRIT-02`).
  - Add Account deletion (`deleteUser` + Firestore cleanup), password reset, and plain-language copy (`CRIT-03`, `MED-08`).
  - Add `dir="rtl"` / `dir="auto"` for Arabic (`HIGH-03`), `el: "el-GR"` to `SPEECH_LANG_MAP` (`HIGH-04`), local-timezone daily reset (`MED-03`), contrast fix (`MED-01`), closed Shadow DOM (`MED-07`), and `S1`–`S12` UI fixes.
  - Run `npm test`, `audit/audit-checks.test.mjs`, and `npm run build:release`.

## What Only You Can Do (`NEEDS ME`)
1. **Firebase App Check & Backend Proxy (`P0-1` / `CRIT-01`):**
   - Decide whether to deploy a Firebase Cloud Function / backend proxy for Gemini AI calls (recommended for MV3 extensions) so no debug token is needed in the client.
   - Verify Firebase Console → **App Check** → **APIs → Firebase AI Logic** metrics.
2. **Firebase Auth & Google OAuth2 (`P0-3`):**
   - Pin the Chrome Extension `"key"` in `manifest.json` (or use the published Chrome Web Store extension ID).
   - Add `https://<extension-id>.chromiumapp.org/` to Google Cloud Console OAuth2 Authorized Redirect URIs and verify Google Sign-In in Firebase Console → **Authentication → Sign-in method**.
3. **Firestore Security Rules (`HIGH-06`):**
   - Deploy/verify `firestore.rules` restricting `users/{uid}` read/write to `request.auth != null && request.auth.uid == uid` with document size validation.
4. **Google Cloud API Key Restrictions & Budget Alerts:**
   - Restrict the Firebase `apiKey` in Google Cloud Console and configure billing budget alerts.
5. **Privacy Policy & Chrome Web Store Dashboard (`Phase 7`):**
   - Host a public Privacy Policy URL with a **Limited Use** statement matching Nudge's exact data flows (page text snippets to Gemini, optional account/saved words to Firebase).
   - Complete the CWS Developer Dashboard Privacy Practices disclosures, upload store screenshots/promo assets, and submit the clean `--release` ZIP.
