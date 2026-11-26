/**
 * Lightweight client-side language detection for Nudge.
 * Ensures Nudge triggers on English / Google-translated-to-English text
 * and skips pages written in non-English languages.
 */

const NON_LATIN_SCRIPT_RE =
  /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u1100-\u11FF\u0600-\u06FF\u0900-\u097F\u0400-\u04FF]/g;

const SCRIPT_REGEX = {
  ja: /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/g,
  ko: /[\uAC00-\uD7AF\u1100-\u11FF]/g,
  zh: /[\u4E00-\u9FFF]/g,
  ar: /[\u0600-\u06FF]/g,
  hi: /[\u0900-\u097F]/g,
  sa: /[\u0900-\u097F]/g,
  ru: /[\u0400-\u04FF]/g,
};

const STOPWORDS = {
  en: new Set([
    "the", "and", "is", "in", "to", "of", "that", "it", "for", "with",
    "on", "as", "are", "this", "from", "was", "be", "by", "or", "at", "an",
  ]),
  de: new Set(["der", "die", "das", "und", "ist", "nicht", "ein", "eine", "mit", "auf", "für", "von", "zu", "ich", "sie", "wir", "aber"]),
  es: new Set(["el", "la", "los", "las", "de", "que", "y", "en", "un", "una", "por", "para", "con", "es", "no", "se", "su"]),
  fr: new Set(["le", "la", "les", "de", "des", "et", "est", "en", "un", "une", "pour", "dans", "que", "qui", "pas", "sur", "avec"]),
  it: new Set(["il", "lo", "la", "i", "gli", "le", "di", "che", "e", "in", "un", "una", "per", "con", "non", "sono", "da"]),
  pt: new Set(["o", "a", "os", "as", "de", "que", "e", "em", "um", "uma", "para", "com", "não", "por", "se", "na", "no"]),
  tr: new Set(["ve", "bir", "bu", "da", "de", "için", "ile", "olarak", "gibi", "daha", "çok", "ama", "ne", "var", "ben"]),
  vi: new Set(["và", "của", "là", "có", "trong", "cho", "không", "được", "với", "một", "những", "này", "người", "khi", "đã"]),
  nl: new Set(["de", "het", "een", "en", "van", "ik", "te", "dat", "die", "in", "is", "niet", "op", "voor", "met", "zijn"]),
};

function countMatches(words, stopwordSet) {
  let hits = 0;
  for (const w of words) {
    if (stopwordSet.has(w)) hits++;
  }
  return hits;
}

/**
 * Returns true if the text appears to be English (including Google-translated English).
 * Skips non-English pages such as untranslated German, Japanese, Arabic, etc.
 * @param {string} text
 * @returns {boolean}
 */
export function isEnglishText(text) {
  if (!text || !text.trim()) return false;
  const sample = text.slice(0, 1500);

  const nonSpace = sample.replace(/\s+/g, "");
  if (!nonSpace.length) return false;

  const nonLatinMatches = sample.match(NON_LATIN_SCRIPT_RE);
  if ((nonLatinMatches ? nonLatinMatches.length : 0) / nonSpace.length >= 0.15) {
    return false;
  }

  const words = sample
    .toLowerCase()
    .replace(/[^\p{L}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return false;

  const enHits = countMatches(words, STOPWORDS.en);

  for (const [lang, set] of Object.entries(STOPWORDS)) {
    if (lang === "en") continue;
    const otherHits = countMatches(words, set);
    if (otherHits >= 2 && otherHits > enHits) {
      return false;
    }
  }

  if (words.length >= 12 && enHits < 2) {
    return false;
  }

  return true;
}

/**
 * Returns true if the text appears to already be written in targetLanguageId.
 * @param {string} text
 * @param {string} targetLanguageId
 * @returns {boolean}
 */
export function isPredominantlyTargetLanguage(text, targetLanguageId) {
  if (!text || !targetLanguageId) return false;
  const sample = text.slice(0, 1500);

  const scriptRe = SCRIPT_REGEX[targetLanguageId];
  if (scriptRe) {
    const nonSpace = sample.replace(/\s+/g, "");
    if (!nonSpace.length) return false;
    const matches = sample.match(scriptRe);
    return (matches ? matches.length : 0) / nonSpace.length >= 0.2;
  }

  const targetStop = STOPWORDS[targetLanguageId];
  if (!targetStop) return false;

  const words = sample
    .toLowerCase()
    .replace(/[^\p{L}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length < 6) return false;

  const targetHits = countMatches(words, targetStop);
  const enHits = countMatches(words, STOPWORDS.en);

  return targetHits >= 3 && targetHits > enHits;
}
