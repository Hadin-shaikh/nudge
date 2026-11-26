import { getModels, InferenceSource, ensureAppCheck } from "./firebase.js";
import { THEMES } from "../shared/themes.js";

const PROPER_BLOCKLIST = new Set([
  "wikipedia", "wiki", "youtube", "google", "facebook", "amazon", "twitter",
  "instagram", "tiktok", "reddit", "netflix", "apple", "microsoft",
  "spotify", "linkedin", "discord", "whatsapp", "uber", "airbnb",
]);

function buildSystemPrompt(count, focus = "All") {
  const focusNote =
    focus && focus !== "All" ? ` Prioritize ${focus.toLowerCase()} items.` : "";
  return `Pick ${count} distinct everyday English words or short phrases from Input and teach them in Target language.${focusNote}
NEVER pick proper nouns, brand names, or site names (e.g. Wikipedia, Wiki, YouTube, Google, Amazon).
For "rule", give a practical grammar/usage tip (e.g. reading + particle/verb form for Japanese, article + plural for German). NEVER invent gender for languages without grammatical gender.
Keep each field concise (max 10 words). JSON array ONLY:
[{"phrase":"<exact english word from Input>","translation":"<target>","why":"<1-line context>","rule":"<practical grammar/usage tip in Target language>","example":"<short sentence in target lang>","exampleTranslation":"<english translation>"}]`;
}

/**
 * Strip accidental markdown code fences from model output.
 * Also recovers complete JSON objects if the array was truncated at maxOutputTokens.
 * @param {string} rawText
 * @returns {string}
 */
export function stripMarkdownFences(rawText) {
  let trimmed = (rawText || "").trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)(?:\s*```)?$/i);
  if (fenced) trimmed = fenced[1].trim();
  const arrayMatch = trimmed.match(/\[[\s\S]*\]/);
  if (arrayMatch) return arrayMatch[0];

  // Recover complete {...} objects from a truncated JSON array
  const startIdx = trimmed.indexOf("[");
  if (startIdx !== -1) {
    const partial = trimmed.slice(startIdx);
    const lastClose = partial.lastIndexOf("}");
    if (lastClose !== -1) {
      return `${partial.slice(0, lastClose + 1)}]`;
    }
  }
  return trimmed;
}

/**
 * Parse and validate card JSON against the original input text.
 * Keeps valid cards rather than discarding the whole batch if one item is off.
 * @param {string} rawText
 * @param {string} originalText
 * @param {"On-Device" | "Cloud"} sourceLabel
 */
export function parseAndValidateCards(rawText, originalText, sourceLabel) {
  const cleaned = stripMarkdownFences(rawText);
  const parsed = JSON.parse(cleaned);
  const items = Array.isArray(parsed) ? parsed : parsed?.cards;

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Validation failed: expected at least 1 card.");
  }

  const normOriginal = originalText.replace(/\s+/g, " ").toLowerCase();
  const valid = [];

  for (const item of items.slice(0, 20)) {
    if (!item || typeof item !== "object") continue;

    const phrase = typeof item.phrase === "string" ? item.phrase.trim() : "";
    const translation = typeof item.translation === "string" ? item.translation.trim() : "";
    const why = typeof item.why === "string" ? item.why.trim() : "";
    const rule = typeof item.rule === "string" ? item.rule.trim() : "";
    const example = typeof item.example === "string" ? item.example.trim() : "";
    const exampleTranslation =
      typeof item.exampleTranslation === "string" ? item.exampleTranslation.trim() : "";

    if (!phrase || !translation || !why || !rule || !example || !exampleTranslation) {
      continue;
    }

    const normPhrase = phrase.replace(/\s+/g, " ").toLowerCase();
    if (normPhrase.length < 2 || !normOriginal.includes(normPhrase)) {
      continue;
    }

    // Filter out proper nouns / brand names the model slipped in
    if (PROPER_BLOCKLIST.has(normPhrase)) {
      continue;
    }

    valid.push({
      phrase,
      translation,
      why,
      rule,
      example,
      exampleTranslation,
      source: sourceLabel,
    });
  }

  if (valid.length === 0) {
    throw new Error("Validation failed: no valid cards matched input text.");
  }

  return valid;
}

function resolveLanguageName(settings = {}) {
  const id = settings?.language || settings?.targetLanguage || "de";
  return THEMES[id]?.name || id;
}

function resolveRequestedCount(settings = {}) {
  const raw = Number(settings?.batchCount) || Number(settings?.highlightsPerPage) || 5;
  return Math.min(20, Math.max(1, raw));
}

function buildCardsPrompt(text, settings = {}) {
  const targetLanguage = resolveLanguageName(settings);
  const level = settings?.level || "Beginner";
  const focus = settings?.focus || "All";
  const count = resolveRequestedCount(settings);
  return `${buildSystemPrompt(count, focus)}

Target language: ${targetLanguage} (${level})
Input: ${JSON.stringify(text)}
Output:`;
}

/**
 * Generate validated learning cards from English/translated input text.
 * Tries PREFER_ON_DEVICE first and retries once on Cloud if validation or on-device fails.
 * @param {string} text
 * @param {Record<string, any>} [settings]
 */
export async function getCards(text, settings = {}) {
  if (!text || !text.trim()) {
    return [];
  }

  await ensureAppCheck();
  const { hybridModel, cloudModel } = getModels();
  const prompt = buildCardsPrompt(text, settings);
  const count = resolveRequestedCount(settings);
  const maxOutputTokens = Math.min(1400, Math.max(220, count * 70));
  const t0 = Date.now();

  try {
    const res = await hybridModel.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens, temperature: 0.2 },
    });
    const source =
      res.response.inferenceSource === InferenceSource.ON_DEVICE ? "On-Device" : "Cloud";
    const cards = parseAndValidateCards(res.response.text(), text, source);
    console.log("[Nudge AI] Hybrid succeeded", { source, ms: Date.now() - t0, count: cards.length });
    return cards;
  } catch (err) {
    console.log("[Nudge AI] Hybrid fallback to Cloud", { ms: Date.now() - t0, reason: err?.message });
    const cloudRes = await cloudModel.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens, temperature: 0.2 },
    });
    return parseAndValidateCards(cloudRes.response.text(), text, "Cloud");
  }
}

/**
 * Explain a card in 3-4 sentences using Cloud Gemini, with On-Device fallback.
 * @param {{ phrase: string, translation?: string, rule?: string }} card
 * @param {Record<string, any>} [settings]
 * @returns {Promise<{ text: string, source: "Cloud" | "On-Device" }>}
 */
export async function explainCard(card, settings = {}) {
  await ensureAppCheck();
  const { hybridModel, cloudModel } = getModels();
  const phrase = card?.phrase || "";
  const translation = card?.translation || "";
  const targetLanguage = resolveLanguageName(settings);

  const prompt = `Explain the ${targetLanguage} translation "${translation}" for "${phrase}" in 3 simple English sentences (nuance, usage, 1 tip). No markdown.`;

  try {
    const res = await cloudModel.generateContent(prompt);
    return {
      text: res.response.text().trim(),
      source: "Cloud",
    };
  } catch (cloudErr) {
    console.log("[Nudge AI] Explain Cloud fallback to Hybrid", cloudErr?.message);
    const res = await hybridModel.generateContent(prompt);
    const source =
      res.response.inferenceSource === InferenceSource.ON_DEVICE ? "On-Device" : "Cloud";
    return {
      text: res.response.text().trim(),
      source,
    };
  }
}
