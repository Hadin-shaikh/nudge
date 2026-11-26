# Nudge

Calm, contextual language nudges as you browse — powered by Gemini Nano (on-device) with Gemini 2.5 Flash (cloud) fallback via Firebase AI.

Licensed under [Apache-2.0](LICENSE).

## Setup & Extension Install (For Testing)

### 1. Clone & Build
```bash
git clone https://github.com/Hadin-shaikh/nudge.git
cd nudge
npm install
npm run build
```

This builds and stages the unpacked Chrome extension into `extension/` (via `dist/`).

### 2. Optional: Cloud Fallback / "Explain more" Debug Token
On-device Gemini Nano works without a token. For Cloud Gemini fallback and **Explain more**, create `src/ai/local-secrets.js` (gitignored) with your Firebase App Check debug token before running `npm run build`:
```js
export const APPCHECK_DEBUG_TOKEN = "YOUR_DEBUG_TOKEN";
```

### 3. Load in Chrome
1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select the `extension/` folder (not `dist/`)
4. Open Nudge **Options** (via the extension popup → **Open Settings**) to pick your target language, proficiency level (`Beginner` / `Intermediate` / `Advanced`), and comfort limits
5. Visit any English webpage (e.g. Wikipedia) to see highlighted words and hover cards
