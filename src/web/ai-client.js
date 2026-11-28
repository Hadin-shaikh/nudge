/**
 * Direct browser AI client for the hosted Nudge web demo (nudge-f80fa.web.app).
 * 1. Checks Chrome built-in on-device AI (window.LanguageModel / self.ai.languageModel).
 * 2. Otherwise calls Firebase AI Logic (gemini-2.5-flash) directly without blocking on
 *    extension-only App Check debug tokens.
 * 3. Wraps every request in a 15-second AbortController timeout and surfaces the exact error.
 */
import { initializeApp, getApps } from "firebase/app";
import { getAI, getGenerativeModel, GoogleAIBackend } from "firebase/ai";
import { THEMES } from "../shared/themes.js";
import { isEnglishText } from "../shared/languageDetect.js";
import { parseAndValidateCards, stripMarkdownFences } from "../ai/index.js";

const firebaseConfig = {
  apiKey: "AIzaSyBH9hrN391_gdMfNYea3Z8KvEQNaXiMng4",
  authDomain: "nudge-f80fa.firebaseapp.com",
  projectId: "nudge-f80fa",
  storageBucket: "nudge-f80fa.firebasestorage.app",
  messagingSenderId: "598658403082",
  appId: "1:598658403082:web:f3d72c724ff29631dcc8f3",
  measurementId: "G-TJ814XS3HF",
};

const WEB_TIMEOUT_MS = 15000;
const WEB_CLOUD_MODEL = "gemini-2.5-flash";

function getWebApp() {
  const existing = getApps();
  return existing.length ? existing[0] : initializeApp(firebaseConfig);
}

let webModel = null;
function getWebCloudModel() {
  if (!webModel) {
    const ai = getAI(getWebApp(), { backend: new GoogleAIBackend() });
    webModel = getGenerativeModel(ai, { model: WEB_CLOUD_MODEL });
  }
  return webModel;
}

function resolveLanguageName(settings = {}) {
  const id = settings?.language || "ja";
  return THEMES[id]?.name || id;
}

async function tryOnDevicePrompt(promptText, signal) {
  const api = globalThis.LanguageModel || globalThis.ai?.languageModel;
  if (!api || typeof api.availability !== "function" || typeof api.create !== "function") {
    return null;
  }
  try {
    const avail = await Promise.race([
      api.availability(),
      new Promise((resolve) => setTimeout(() => resolve("unavailable"), 400)),
    ]);
    // Immediately skip on-device if unavailable, downloading, or downloadable so cloud responds in 1-2s
    if (avail !== "available" && avail !== "readily") return null;
    const session = await Promise.race([
      api.create({ signal }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("On-device session timeout")), 2500)),
    ]);
    try {
      const text = await session.prompt(promptText, { signal });
      return { text: String(text || "").trim(), source: "On-device" };
    } finally {
      session.destroy?.();
    }
  } catch {
    return null;
  }
}

async function withAbortTimeout(fn) {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new Error(`Request timed out after ${WEB_TIMEOUT_MS / 1000}s.`)),
    WEB_TIMEOUT_MS
  );
  try {
    return await Promise.race([
      fn(controller.signal),
      new Promise((_, reject) => {
        controller.signal.addEventListener("abort", () => {
          reject(controller.signal.reason || new Error("Request timed out after 15s."));
        });
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function formatErr(err) {
  const msg = err?.message || String(err || "Unknown AI error");
  if (/appcheck|app-check|401|403/i.test(msg)) {
    return `Firebase AI auth/App Check error: ${msg}`;
  }
  return msg;
}

async function generateDirect(promptText, { json = false, maxOutputTokens = 700 } = {}) {
  try {
    return await withAbortTimeout(async (signal) => {
      const onDevice = await tryOnDevicePrompt(promptText, signal);
      if (onDevice?.text) return onDevice;

      const model = getWebCloudModel();
      const generationConfig = { maxOutputTokens };
      if (json) generationConfig.responseMimeType = "application/json";

      const res = await model.generateContent({
        contents: [{ role: "user", parts: [{ text: promptText }] }],
        generationConfig,
      });
      return { text: res.response.text().trim(), source: "Cloud" };
    });
  } catch (err) {
    throw new Error(formatErr(err));
  }
}

function parseJsonObj(raw) {
  let cleaned = stripMarkdownFences(raw);
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) cleaned = match[0];
  return JSON.parse(cleaned);
}

export async function getCards(text, settings = {}) {
  if (!text || !text.trim()) return [];
  const targetLanguage = resolveLanguageName(settings);
  const level = settings?.level || "Beginner";
  const count = Math.min(8, Math.max(3, Number(settings?.highlightsPerPage) || 5));

  const prompt = `Pick ${count} distinct English words or phrases from Input and teach them in ${targetLanguage} for a ${level} learner.
Strict language rules (ALL levels):
- ${targetLanguage} ONLY: "translation" and "example".
- English ONLY: "why", "rule", and "exampleTranslation".
- NEVER write "why" or "rule" in ${targetLanguage}—even at Advanced level.
Copy "phrase" verbatim from Input. JSON array ONLY:
[{"phrase":"<exact english phrase from Input>","translation":"<${targetLanguage} only>","why":"<1-line context in English>","rule":"<practical grammar tip in English>","example":"<short sentence in ${targetLanguage} only>","exampleTranslation":"<english translation>"}]

Input: ${text.slice(0, 1400)}`;

  const { text: raw, source } = await generateDirect(prompt, { json: true, maxOutputTokens: 650 });
  return parseAndValidateCards(raw, text, source);
}

export async function explainCard(card, settings = {}) {
  const targetLanguage = resolveLanguageName(settings);
  const prompt = `Explain the ${targetLanguage} translation "${card?.translation || ""}" for "${card?.phrase || ""}" for a ${settings?.level || "Beginner"} learner in 3 clear English sentences (nuance, usage, 1 practical tip). Write strictly in English ONLY. No markdown.`;
  return generateDirect(prompt, { maxOutputTokens: 220 });
}

export async function translateSelection(phrase, context = "", settings = {}) {
  const cleanPhrase = (phrase || "").trim().slice(0, 120);
  if (!cleanPhrase) throw new Error("No text selected.");
  const targetLanguage = resolveLanguageName(settings);
  const level = settings?.level || "Beginner";
  const prompt = `Translate "${cleanPhrase}" into ${targetLanguage} for a ${level} learner (context: ${JSON.stringify(
    context.slice(0, 200)
  )}). Write "translation" and "example" in ${targetLanguage} ONLY; write "why", "rule", and "exampleTranslation" in English ONLY. Return JSON object ONLY:
{"phrase":${JSON.stringify(cleanPhrase)},"translation":"<${targetLanguage}>","why":"<English>","rule":"<English>","example":"<${targetLanguage}>","exampleTranslation":"<English>"}`;
  const { text: raw, source } = await generateDirect(prompt, { json: true, maxOutputTokens: 320 });
  const parsed = parseJsonObj(raw);
  return {
    phrase: cleanPhrase,
    translation: String(parsed.translation || "").trim(),
    why: String(parsed.why || "").trim(),
    rule: String(parsed.rule || "").trim(),
    example: String(parsed.example || "").trim(),
    exampleTranslation: String(parsed.exampleTranslation || "").trim(),
    source,
  };
}

export async function generateTestPrompt(settings = {}, options = {}) {
  const targetLanguage = resolveLanguageName(settings);
  const level = settings?.level || "Beginner";
  const mode = options?.mode === "reply" ? "reply" : "translate";
  const savedCard = options?.savedCard || null;
  const savedWord = typeof options?.savedWord === "string" ? options.savedWord.trim() : "";
  const prev = Array.isArray(options?.previousPrompts) ? options.previousPrompts.slice(-4) : [];
  const savedDirective = savedCard?.phrase
    ? `Include the concept "${savedCard.phrase}" (${savedCard.translation || ""}).`
    : savedWord
    ? `Include the word or concept "${savedWord}".`
    : "";
  const avoidDirective = prev.length
    ? `Do NOT repeat these previous prompts: ${JSON.stringify(prev)}.`
    : "";

  const prompt =
    mode === "reply"
      ? `Generate 1 short ${level} conversational prompt in ${targetLanguage} (1 sentence) for a learner to reply to, plus a brief English hint and English translation. ${savedDirective} ${avoidDirective} Return JSON ONLY: {"promptText":"<${targetLanguage}>","promptTranslation":"<English>","hint":"<English>"}`
      : `Generate 1 short ${level} English sentence (6-14 words) for the learner to translate into ${targetLanguage}, plus a brief English grammar/vocab hint. ${savedDirective} ${avoidDirective} Return JSON ONLY: {"promptText":"<English>","hint":"<English>"}`;

  const { text: raw, source } = await generateDirect(prompt, { json: true, maxOutputTokens: 240 });
  const parsed = parseJsonObj(raw);
  return {
    promptText: String(parsed.promptText || "").trim(),
    promptTranslation: String(parsed.promptTranslation || "").trim(),
    hint: String(parsed.hint || "").trim(),
    source,
  };
}

export async function evaluateTestAnswer(promptText, userAnswer, settings = {}, options = {}) {
  const answer = (userAnswer || "").trim();
  if (!answer) throw new Error("Write a sentence first.");
  const targetLanguage = resolveLanguageName(settings);
  const level = settings?.level || "Beginner";
  const mode = options?.mode === "reply" ? "reply" : "translate";

  const prompt = `Evaluate this ${level} learner's ${targetLanguage} ${mode === "reply" ? "reply" : "translation"}.
Prompt: ${JSON.stringify(promptText || "(Free writing)")}
Learner answer: ${JSON.stringify(answer)}
Return JSON ONLY:
{"writtenInTargetLanguage":true,"accuracy":85,"corrected":"<natural ${targetLanguage} sentence>","mistakes":[{"wrong":"<span or empty>","right":"<fix>","reason":"<English explanation>"}],"howToSolve":["<English tip 1>","<English tip 2>"]}`;

  const { text: raw, source } = await generateDirect(prompt, { json: true, maxOutputTokens: 650 });
  const parsed = parseJsonObj(raw);
  const wrongLang = parsed.writtenInTargetLanguage === false || isEnglishText(answer);
  const mistakes = Array.isArray(parsed.mistakes)
    ? parsed.mistakes.map((m) => ({
        wrong: String(m?.wrong || "").trim(),
        right: String(m?.right || "").trim(),
        reason: String(m?.reason || "").trim(),
      }))
    : [];
  const howToSolve = Array.isArray(parsed.howToSolve)
    ? parsed.howToSolve.map((s) => String(s || "").trim()).filter(Boolean)
    : [];
  let accuracy = Number.isFinite(Number(parsed.accuracy)) ? Math.round(Number(parsed.accuracy)) : 75;
  if (wrongLang) accuracy = Math.min(accuracy, 10);

  return {
    accuracy: Math.min(100, Math.max(0, accuracy)),
    corrected: String(parsed.corrected || answer).trim(),
    mistakes,
    howToSolve: howToSolve.length ? howToSolve : ["Compare your sentence with the natural version above."],
    guide: howToSolve.join(" "),
    source,
  };
}
