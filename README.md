# Nudge

Calm, contextual language learning as you browse — powered by Chrome's built-in Gemini Nano (on-device) with Gemini (`gemini-3.5-flash-lite`) cloud fallback via Firebase AI Logic.

Licensed under [Apache-2.0](LICENSE).

---

## 1. Install & Load in Chrome

### Clone & Build
```bash
git clone https://github.com/Hadin-shaikh/nudge.git
cd nudge
npm install
npm run build
```
This builds the extension into `dist/` and stages the ready-to-load folder at `extension/`.

*(Optional — local Cloud AI debug token)*: On-device Gemini Nano works without a token. For Cloud Gemini fallback and **Explain more** in local builds, create `src/ai/local-secrets.js` (gitignored) before `npm run build`:
```js
export const APPCHECK_DEBUG_TOKEN = "YOUR_FIREBASE_APPCHECK_DEBUG_TOKEN";
```

### Load Unpacked in Chrome
1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select the **`extension/`** folder

---

## 2. How to Use

1. **Enable reading (first run):** Click the Nudge extension icon (or open **Open Settings**) and click **Accept & enable reading** on the privacy notice. *(No page text is scanned before you accept.)*
2. **Pick your language & level:** In **Preferences**, choose from 15 languages, set your level (`Beginner` / `Intermediate` / `Advanced`), and set highlights per page / per day.
3. **Read & hover:** Visit any English webpage (e.g. Wikipedia). Nudge highlights matching words inline. Hover any highlight to:
   - Hear pronunciation (**Speak**)
   - Save to your word bank (**Save**)
   - Hide words you already know (**Already know**, with **Undo**)
   - Get a deeper AI breakdown (**Explain more**)
4. **Select & translate:** Highlight any phrase on a page and click the floating translate button.
5. **Quick controls (Popup):** Pause Nudge for **1 hour** across all tabs or turn it off for the current site.
6. **Practice & export (Options):**
   - **Saved words:** Export your deck to **CSV** (UTF-8) or **Anki TSV**.
   - **Practice test:** Practice **Translate**, **Free reply**, or offline **Review saved** flashcards.
   - **Account (optional):** Sign in to sync settings and saved words, reset password, or delete your account and data.
