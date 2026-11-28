import { getModels, InferenceSource, ensureAppCheck } from "./firebase.js";
import { THEMES } from "../shared/themes.js";
import { isEnglishText } from "../shared/languageDetect.js";

const PROPER_BLOCKLIST = new Set([
  "wikipedia", "wiki", "youtube", "google", "facebook", "amazon", "twitter",
  "instagram", "tiktok", "reddit", "netflix", "apple", "microsoft",
  "spotify", "linkedin", "discord", "whatsapp", "uber", "airbnb",
]);

function getLevelGuidance(level = "Beginner") {
  if (level === "Advanced") {
    return `Level is ADVANCED (C1-C2):
- NEVER pick basic single everyday words (like "book", "good", "time", "start").
- Prioritize multi-word expressions, idioms, phrasal verbs, or sophisticated 2-4 word phrases from Input.
- Write nuanced grammar/register notes and natural, complex example sentences.`;
  }
  if (level === "Intermediate") {
    return `Level is INTERMEDIATE (B1-B2):
- Avoid overly basic A1 single words.
- At least half of your picks MUST be 2-3 word phrases, collocations, or tougher intermediate vocabulary from Input.
- Give practical grammar/usage tips and natural intermediate example sentences.`;
  }
  return `Level is BEGINNER (A1-A2):
- Pick common, single everyday English words (1 word) that a beginner uses daily.
- Keep grammar notes simple and use short present-tense example sentences.`;
}

function buildSystemPrompt(count, focus = "All", level = "Beginner") {
  const focusNote =
    focus && focus !== "All" ? ` Prioritize ${focus.toLowerCase()} items.` : "";
  return `Pick ${count} distinct English items from Input and teach them in Target language.${focusNote}
${getLevelGuidance(level)}
NEVER pick proper nouns, brand names, or site names (e.g. Wikipedia, Wiki, YouTube, Google, Amazon).
For "rule", give a practical grammar/usage tip (e.g. reading + particle/verb form for Japanese, article + plural for German). NEVER invent gender for languages without grammatical gender.
Keep each field concise (max 12 words), NEVER leave any field empty, and copy "phrase" verbatim from Input. JSON array ONLY:
[{"phrase":"<exact english word or phrase from Input>","translation":"<target>","why":"<1-line context>","rule":"<practical grammar/usage tip in Target language>","example":"<short sentence in target lang>","exampleTranslation":"<english translation>"}]`;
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
    const rule = typeof item.rule === "string" && item.rule.trim() ? item.rule.trim() : "Contextual usage.";
    const example = typeof item.example === "string" ? item.example.trim() : "";
    const exampleTranslation =
      typeof item.exampleTranslation === "string" ? item.exampleTranslation.trim() : "";

    if (!phrase || !translation || !why || !example) {
      continue;
    }

    const normPhrase = phrase.replace(/\s+/g, " ").replace(/^["'.,!?]+|["'.,!?]+$/g, "").toLowerCase();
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
  return `${buildSystemPrompt(count, focus, level)}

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

  const withTimeout = (promise, ms) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(`AI request timed out after ${ms}ms`)), ms)),
    ]);

  await withTimeout(ensureAppCheck(), 2500);
  const { hybridModel, cloudModel } = getModels();
  const prompt = buildCardsPrompt(text, settings);
  const count = resolveRequestedCount(settings);
  const maxOutputTokens = Math.min(480, Math.max(260, count * 75));
  const t0 = Date.now();
  const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;

  if (isOnline) {
    try {
      const cloudRes = await withTimeout(
        cloudModel.generateContent({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens,
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
        5500
      );
      const cards = parseAndValidateCards(cloudRes.response.text(), text, "Cloud");
      console.log("[Nudge AI] Cloud succeeded", { ms: Date.now() - t0, count: cards.length });
      return cards;
    } catch (cloudErr) {
      console.log("[Nudge AI] Cloud fallback to Hybrid", { ms: Date.now() - t0, reason: cloudErr?.message });
    }
  }

  const res = await withTimeout(
    hybridModel.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens,
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
    3500
  );
  const source =
    res.response.inferenceSource === InferenceSource.ON_DEVICE ? "On-Device" : "Cloud";
  return parseAndValidateCards(res.response.text(), text, source);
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
  const level = settings?.level || "Beginner";
  const targetLanguage = resolveLanguageName(settings);

  const prompt = `Explain the ${targetLanguage} translation "${translation}" for "${phrase}" for a ${level} learner in 3 clear English sentences (nuance, usage, 1 practical tip). No markdown.`;

  try {
    const res = await cloudModel.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens: 180,
        temperature: 0.2,
      },
    });
    return {
      text: res.response.text().trim(),
      source: "Cloud",
    };
  } catch (cloudErr) {
    console.log("[Nudge AI] Explain Cloud fallback to Hybrid", cloudErr?.message);
    const res = await hybridModel.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 180, temperature: 0.2 },
    });
    const source =
      res.response.inferenceSource === InferenceSource.ON_DEVICE ? "On-Device" : "Cloud";
    return {
      text: res.response.text().trim(),
      source,
    };
  }
}

/**
 * Translate a user-selected word or phrase into a full Nudge hover card.
 */
export async function translateSelection(phrase, context = "", settings = {}) {
  const cleanPhrase = (phrase || "").trim().slice(0, 120);
  if (!cleanPhrase) throw new Error("No text selected.");

  const targetLanguage = resolveLanguageName(settings);
  const level = settings?.level || "Beginner";

  const prompt = `Translate the selected English text into ${targetLanguage} for a ${level} learner.
Selected: ${JSON.stringify(cleanPhrase)}
Page context: ${JSON.stringify((context || "").slice(0, 240))}
Return a single JSON object ONLY:
{"phrase":${JSON.stringify(cleanPhrase)},"translation":"<target>","why":"<1-line meaning in context>","rule":"<practical grammar/usage tip, never invent gender>","example":"<short sentence in ${targetLanguage}>","exampleTranslation":"<english translation>"}`;

  const parseObj = (raw, sourceLabel) => {
    let cleaned = (raw || "").trim();
    const fenced = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (fenced) cleaned = fenced[1].trim();
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(objMatch ? objMatch[0] : cleaned);
    if (!parsed?.translation || !parsed?.example) {
      throw new Error("Incomplete translation card.");
    }
    return {
      phrase: cleanPhrase,
      translation: String(parsed.translation).trim(),
      why: String(parsed.why || "Selected phrase translation.").trim(),
      rule: String(parsed.rule || "Review usage in the example below.").trim(),
      example: String(parsed.example).trim(),
      exampleTranslation: String(parsed.exampleTranslation || "").trim(),
      source: sourceLabel,
    };
  };

  const withTimeout = (promise, ms) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error("AI request timed out.")), ms)),
    ]);

  try {
    await withTimeout(ensureAppCheck(), 2500);
    const { hybridModel } = getModels();
    const res = await withTimeout(
      hybridModel.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: 200,
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
      4000
    );
    const source =
      res.response.inferenceSource === InferenceSource.ON_DEVICE ? "On-Device" : "Cloud";
    return parseObj(res.response.text(), source);
  } catch {
    try {
      await withTimeout(ensureAppCheck(), 2000);
      const { cloudModel } = getModels();
      const cloudRes = await withTimeout(
        cloudModel.generateContent({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens: 200,
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
        4000
      );
      return parseObj(cloudRes.response.text(), "Cloud");
    } catch {
      const targetCode = settings?.language === "zh" ? "zh-CN" : settings?.language === "pt" ? "pt-PT" : settings?.language || "ja";
      const url = new URL("https://translate.googleapis.com/translate_a/single");
      url.searchParams.set("client", "gtx");
      url.searchParams.set("sl", "en");
      url.searchParams.set("tl", targetCode);
      url.searchParams.set("dt", "t");
      url.searchParams.set("q", cleanPhrase);
      const resp = await fetch(url.toString(), { headers: { Accept: "application/json" } });
      if (!resp.ok) throw new Error("Translation service is unavailable.");
      const data = await resp.json();
      const translated = Array.isArray(data?.[0])
        ? data[0].map((p) => (Array.isArray(p) ? p[0] : "")).filter(Boolean).join("")
        : "";
      if (!translated) throw new Error("No translation found.");
      return {
        phrase: cleanPhrase,
        translation: translated,
        why: "Quick translation fallback.",
        rule: "Click Explain more for full grammar notes.",
        example: translated,
        exampleTranslation: cleanPhrase,
        source: "Cloud",
      };
    }
  }
}

function safeParseJsonObject(raw) {
  let cleaned = (raw || "").trim();
  const fenced = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) cleaned = fenced[1].trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }
  cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");
  try {
    return JSON.parse(cleaned);
  } catch {
    const normalized = cleaned
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\r?\n/g, " ");
    return JSON.parse(normalized);
  }
}

const FALLBACK_PROMPTS = {
  translate: [
    { prompt: "The cat is sitting on the warm mat.", hint: "Use present tense and a location preposition." },
    { prompt: "I would like a cup of coffee, please.", hint: "Use a polite request form." },
    { prompt: "We are meeting our friends at the station tomorrow.", hint: "Place time before place where natural." },
    { prompt: "She reads a book every evening before sleep.", hint: "Check verb agreement for third person singular." },
  ],
  reply: {
    de: [
      { prompt: "Was möchtest du heute Abend essen?", promptTranslation: "What would you like to eat tonight?", hint: "Use 'Ich möchte ... essen.'" },
      { prompt: "Wie kommst du normalerweise zur Arbeit?", promptTranslation: "How do you usually get to work?", hint: "Use 'mit dem Bus / Zug' or 'zu Fuß'." },
    ],
    ja: [
      { prompt: "今日の夜ご飯は何を食べたいですか。", promptTranslation: "What do you want to eat for dinner tonight?", hint: "Try '〜を食べたいです。'" },
    ],
    fr: [
      { prompt: "Qu'est-ce que tu aimes faire le week-end ?", promptTranslation: "What do you like to do on the weekend?", hint: "Try 'J'aime ...'" },
    ],
  },
};

function pickFallbackPrompt(langId, mode, previousPrompts = []) {
  const pool =
    mode === "reply"
      ? FALLBACK_PROMPTS.reply[langId] || FALLBACK_PROMPTS.translate
      : FALLBACK_PROMPTS.translate;
  const unused = pool.filter((p) => !previousPrompts.includes(p.prompt));
  const list = unused.length ? unused : pool;
  const pick = list[Math.floor(Math.random() * list.length)];
  return {
    prompt: pick.prompt,
    promptTranslation: pick.promptTranslation || "",
    hint: pick.hint || "",
  };
}

/**
 * Generate a level-appropriate practice prompt for the Test section.
 */
export async function generateTestPrompt(settings = {}, options = {}) {
  const withTimeout = (promise, ms) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error("AI prompt timed out.")), ms)),
    ]);

  const targetLanguage = resolveLanguageName(settings);
  const langId = settings?.language || "ja";
  const level = settings?.level || "Beginner";
  const mode = options?.mode === "reply" ? "reply" : "translate";
  const savedWord = (options?.savedWord || "").trim();
  const recent = Array.isArray(options?.previousPrompts) ? options.previousPrompts.slice(-6) : [];

  const modeInstruction =
    mode === "reply"
      ? `Create 1 short ${level}-level conversational prompt or mini-scenario written in ${targetLanguage} (1-2 sentences) for the learner to reply to naturally in ${targetLanguage}.`
      : `Create 1 short ${level}-level English sentence or mini-scenario for a learner to translate into ${targetLanguage}.`;

  const wordInstruction = savedWord
    ? `Naturally include or test this vocabulary concept: ${JSON.stringify(savedWord)}.`
    : "";
  const avoidInstruction = recent.length
    ? `Do NOT repeat any of these previous prompts: ${JSON.stringify(recent)}.`
    : "";

  const prompt = `${modeInstruction}
${wordInstruction}
${avoidInstruction}
Return valid JSON ONLY (no markdown, escape any double quotes inside strings):
${mode === "reply"
  ? `{"prompt":"<prompt text in ${targetLanguage}>","promptTranslation":"<clear English translation of prompt>","hint":"<1 short vocabulary or grammar hint in English>"}`
  : `{"prompt":"<prompt text in English>","promptTranslation":"","hint":"<1 short vocabulary or grammar hint in English>"}`}`;

  const parsePrompt = (raw) => {
    const parsed = safeParseJsonObject(raw);
    return {
      prompt: String(parsed.prompt || "Write two sentences about your morning routine.").trim(),
      promptTranslation: String(parsed.promptTranslation || "").trim(),
      hint: String(parsed.hint || "").trim(),
    };
  };

  try {
    await withTimeout(ensureAppCheck(), 2500);
    const { cloudModel } = getModels();
    const res = await withTimeout(
      cloudModel.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: 180,
          temperature: 0.55,
          responseMimeType: "application/json",
        },
      }),
      6500
    );
    return parsePrompt(res.response.text());
  } catch {
    try {
      const { hybridModel } = getModels();
      const res = await withTimeout(
        hybridModel.generateContent({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens: 180,
            temperature: 0.55,
          },
        }),
        5000
      );
      return parsePrompt(res.response.text());
    } catch {
      return pickFallbackPrompt(langId, mode, recent);
    }
  }
}

/**
 * Evaluate a user's written target-language response with accuracy %, mistakes, and solving guide.
 */
export async function evaluateTestAnswer(promptText, userAnswer, settings = {}, options = {}) {
  const answer = (userAnswer || "").trim();
  if (!answer) throw new Error("Write an answer first.");

  await ensureAppCheck();
  const { hybridModel, cloudModel } = getModels();
  const targetLanguage = resolveLanguageName(settings);
  const level = settings?.level || "Beginner";
  const mode = options?.mode === "reply" ? "reply" : "translate";

  const taskLine = promptText
    ? mode === "reply"
      ? `Target ${targetLanguage} prompt to reply to: ${JSON.stringify(promptText)}`
      : `Target English prompt to translate into ${targetLanguage}: ${JSON.stringify(promptText)}`
    : `Task: Free writing in ${targetLanguage}`;

  const correctionInstruction =
    mode === "reply"
      ? `- The prompt is a question/scenario in ${targetLanguage}. The student must ANSWER it in ${targetLanguage} (do NOT repeat or rewrite the prompt!). Set "corrected" to a natural, level-appropriate REPLY to the prompt in ${targetLanguage}.`
      : `- Set "corrected" to the accurate, natural ${targetLanguage} translation of the English prompt.`;

  const prompt = `You are a strict, fair ${targetLanguage} tutor grading a ${level} learner.
${taskLine}
Student wrote: ${JSON.stringify(answer)}

Grade fairly on a 0-100 scale based on actual error severity:
- 95-100: Fully natural and grammatically accurate.
- 70-85: Right meaning and all core content words are right, with only minor errors (such as a missing article, noun capitalization, or a small spelling typo). Deduct ~8-10% per minor grammar/article error and ~3-5% per typo or capitalization slip.
- 40-65: Right general meaning, but major grammar or word-order errors.
- 0-15: Wrong language (e.g. English instead of ${targetLanguage}) or completely wrong core meaning/vocabulary (e.g. translating 'cat' as 'Hund').

Rubric fields:
1. "writtenInTargetLanguage" (boolean): Is the answer written in ${targetLanguage}?
2. "meaningMismatch" (boolean): True ONLY if the student wrote in the wrong language or used completely wrong core content words/meaning (do NOT set true for missing articles, capitalization, or spelling typos).
3. "meaningScore" (0-50), "grammarScore" (0-30), "spellingScore" (0-20), and "accuracy" (0-100 = sum of the three).
${correctionInstruction}
4. "mistakes": Break out EVERY distinct error separately (do NOT lump the whole sentence into one item). For example, separately list: (a) missing/wrong article, (b) spelling typo, (c) capitalization error. Keep each "reason" concise (under 14 words), and NEVER contradict the student's actual punctuation or mislabel pronouns (such as German 'Ich', 'Du', 'Sie') as 'nouns' when explaining capitalization (call it sentence-start capitalization).
5. "howToSolve": Array of 2-3 short, beginner-friendly rules explaining WHY each mistake happened and HOW to avoid it next time (for example: 'auf + static location uses Dative case: die Matte -> der Matte' and 'All German nouns start with a capital letter').
6. Use single quotes instead of double quotes inside string values.

Return valid JSON ONLY:
{"writtenInTargetLanguage":<true|false>,"meaningMismatch":<true|false>,"meaningScore":<0-50>,"grammarScore":<0-30>,"spellingScore":<0-20>,"accuracy":<0-100>,"corrected":"<natural ${targetLanguage} ${mode === "reply" ? "reply" : "translation"}>","mistakes":[{"wrong":"<specific token/phrase>","right":"<specific fix>","reason":"<under 14 words>"}],"howToSolve":["<rule 1 explaining why & how>","<rule 2>"]}`;

  const parseEval = (raw, sourceLabel, strict = false) => {
    let parsed;
    try {
      parsed = safeParseJsonObject(raw);
    } catch (err) {
      if (strict) throw err;
      const accMatch = (raw || "").match(/"accuracy"\s*:\s*(\d{1,3})/);
      const corrMatch = (raw || "").match(/"corrected"\s*:\s*"([^"]*)"/);
      const guideMatch = (raw || "").match(/"(?:howToSolve|guide)"\s*:\s*"([^"]*)"/);
      if (!accMatch && !corrMatch) {
        throw new Error("Could not parse evaluation response. Please try again.");
      }
      parsed = {
        writtenInTargetLanguage: true,
        meaningMismatch: false,
        accuracy: accMatch ? Number(accMatch[1]) : 65,
        corrected: corrMatch ? corrMatch[1] : answer,
        mistakes: [],
        howToSolve: guideMatch ? [guideMatch[1]] : ["Review vocabulary, capitalization, and word order."],
      };
    }

    let mistakes = Array.isArray(parsed.mistakes)
      ? parsed.mistakes
          .filter((m) => m && (m.wrong || m.reason))
          .map((m) => ({
            wrong: String(m.wrong || "").trim(),
            right: String(m.right || "").trim(),
            reason: String(m.reason || "").trim(),
          }))
      : [];

    if (strict && Number(parsed.accuracy) < 90 && mistakes.length === 0) {
      throw new Error("Incomplete evaluation: missing itemized mistakes.");
    }

    const hasRubric =
      Number.isFinite(Number(parsed.meaningScore)) &&
      Number.isFinite(Number(parsed.grammarScore)) &&
      Number.isFinite(Number(parsed.spellingScore));

    const meaningScore = hasRubric
      ? Math.min(50, Math.max(0, Math.round(Number(parsed.meaningScore))))
      : null;
    const rubricTotal = hasRubric
      ? meaningScore +
        Math.min(30, Math.max(0, Math.round(Number(parsed.grammarScore)))) +
        Math.min(20, Math.max(0, Math.round(Number(parsed.spellingScore))))
      : null;

    let acc = Number.isFinite(Number(parsed.accuracy)) ? Math.round(Number(parsed.accuracy)) : (rubricTotal ?? 0);
    if (rubricTotal !== null) {
      acc = Math.min(acc, rubricTotal);
    }

    const corrected = String(parsed.corrected || answer).trim();
    const rawSolve = parsed.howToSolve ?? parsed.guide;
    let howToSolve = Array.isArray(rawSolve)
      ? rawSolve.map((s) => String(s || "").trim()).filter(Boolean)
      : String(rawSolve || "")
          .split(/\n+/)
          .map((s) => s.replace(/^[-*\d.)\s]+/, "").trim())
          .filter(Boolean);

    if (answer.endsWith("?")) {
      howToSolve = howToSolve.filter((s) => !/add a question mark/i.test(s));
      mistakes = mistakes.filter((m) => !/add a question mark/i.test(m.reason));
    }

    // Strict target-language enforcement
    const clearlyEnglish = isEnglishText(answer);
    const wrongLanguage = parsed.writtenInTargetLanguage === false || clearlyEnglish;

    if (wrongLanguage) {
      acc = clearlyEnglish && parsed.writtenInTargetLanguage === false ? 0 : Math.min(acc, 10);
      const hasLangMistake = mistakes.some((m) => /english|wrong language|target language/i.test(m.reason));
      if (!hasLangMistake) {
        mistakes = [
          {
            wrong: answer,
            right: corrected !== answer ? corrected : "",
            reason: `Written in English instead of ${targetLanguage}.`,
          },
          ...mistakes,
        ];
      }
      if (!howToSolve.length) {
        howToSolve = [`Reply in ${targetLanguage} rather than English using the sample above as a model.`];
      }
    } else if (parsed.meaningMismatch === true && meaningScore !== null && meaningScore <= 15) {
      // Only cap low when core meaning/vocabulary is genuinely wrong (not for missing articles/typos)
      acc = Math.min(acc, 25);
    } else if (mistakes.length > 0 && acc >= 98) {
      acc = 94;
    }

    acc = Math.min(100, Math.max(0, acc));
    if (!howToSolve.length) {
      howToSolve = [`Compare your phrasing with "${corrected}" and note the grammar and spelling differences.`];
    }

    return {
      accuracy: acc,
      corrected,
      mistakes,
      howToSolve,
      guide: howToSolve.join(" "),
      source: sourceLabel,
    };
  };

  const withTimeout = (promise, ms) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error("AI evaluation timed out.")), ms)),
    ]);

  const runCloudEval = async (strict = true) => {
    await withTimeout(ensureAppCheck(), 2500);
    const { cloudModel } = getModels();
    const res = await withTimeout(
      cloudModel.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: 700,
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
      8000
    );
    return parseEval(res.response.text(), "Cloud", strict);
  };

  try {
    try {
      return await runCloudEval(true);
    } catch {
      return await runCloudEval(false);
    }
  } catch {
    const { hybridModel } = getModels();
    const res = await withTimeout(
      hybridModel.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: 700,
          temperature: 0.2,
        },
      }),
      5000
    );
    const source =
      res.response.inferenceSource === InferenceSource.ON_DEVICE ? "On-Device" : "Cloud";
    return parseEval(res.response.text(), source);
  }
}
