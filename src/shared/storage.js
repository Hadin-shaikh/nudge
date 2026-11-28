/**
 * Settings storage bridge for Nudge.
 * Uses chrome.storage.sync in the extension and falls back to localStorage for local preview.
 */

const STORAGE_KEY = "nudge_settings";
const SAVED_CARDS_KEY = "nudge_saved_cards";
const DAILY_COUNT_KEY = "nudge_daily_count";
const PAUSED_UNTIL_KEY = "nudge_paused_until";
const KNOWN_WORDS_KEY = "nudge_known_words";

export const LEVEL_LIMITS = {
  Beginner: { min: 1, max: 25, default: 10 },
  Intermediate: { min: 26, max: 75, default: 35 },
  Advanced: { min: 75, max: 150, default: 100 },
};

export const DEFAULT_SETTINGS = {
  language: "ja",
  level: "Beginner",
  focus: "All",
  highlightsPerPage: 10,
  maxPerDay: 200,
  blockedSites: [],
  consentGranted: false,
  consentStatus: "unset",
};

export function normalizeDomain(rawInput) {
  if (typeof rawInput !== "string") return "";
  let cleaned = rawInput.trim().toLowerCase();
  if (!cleaned) return "";

  cleaned = cleaned.replace(/^[a-z]+:\/\//, "");
  cleaned = cleaned.split("/")[0].split("?")[0].split("#")[0];
  cleaned = cleaned.split(":")[0];
  cleaned = cleaned.replace(/^www\./, "").replace(/\.+$/, "");

  if (!cleaned || /\s/.test(cleaned) || (!cleaned.includes(".") && cleaned !== "localhost")) {
    return "";
  }
  return cleaned;
}

function hasChromeSync() {
  return typeof chrome !== "undefined" && Boolean(chrome?.storage?.sync);
}

export async function getSettings() {
  if (hasChromeSync()) {
    return new Promise((resolve) => {
      chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
        resolve({ ...DEFAULT_SETTINGS, ...(items || {}) });
      });
    });
  }

  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };

  if (hasChromeSync()) {
    return new Promise((resolve) => {
      chrome.storage.sync.set(next, () => resolve(next));
    });
  }

  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private mode errors in preview
  }
  return next;
}

function hasChromeLocal() {
  return typeof chrome !== "undefined" && Boolean(chrome?.storage?.local);
}

export function makeCardId(card, language = "") {
  const lang = (language || card?.language || "").trim().toLowerCase();
  const phrase = (card?.phrase || card?.word || "").trim().toLowerCase();
  return `${phrase}:${lang}`;
}

export async function getSavedCards() {
  if (hasChromeLocal()) {
    return new Promise((resolve) => {
      chrome.storage.local.get({ [SAVED_CARDS_KEY]: [] }, (items) => {
        resolve(Array.isArray(items?.[SAVED_CARDS_KEY]) ? items[SAVED_CARDS_KEY] : []);
      });
    });
  }

  try {
    const raw = globalThis.localStorage?.getItem(SAVED_CARDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeSavedCards(cards) {
  if (hasChromeLocal()) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [SAVED_CARDS_KEY]: cards }, () => resolve(cards));
    });
  }

  try {
    globalThis.localStorage?.setItem(SAVED_CARDS_KEY, JSON.stringify(cards));
  } catch {
    // Ignore storage quota / private mode errors in preview
  }
  return cards;
}

export async function saveCard(card, language = "") {
  const existing = await getSavedCards();
  const lang = (language || card?.language || "").trim().toLowerCase();
  const word = (card?.word || card?.phrase || "").trim();
  const id = makeCardId({ ...card, phrase: word }, lang);
  if (existing.some((item) => item.id === id)) {
    return existing;
  }

  const entry = {
    id,
    word,
    phrase: word,
    translation: card.translation || "",
    language: lang,
    level: card.level || "",
    why: card.why || "",
    rule: card.rule || "",
    example: card.example || "",
    exampleTranslation: card.exampleTranslation || "",
    source: card.source || "On-device",
    sourceUrl: card.sourceUrl || "",
    savedAt: Date.now(),
  };

  return writeSavedCards([entry, ...existing]);
}

export async function removeSavedCard(id) {
  const existing = await getSavedCards();
  const next = existing.filter((item) => item.id !== id);
  return writeSavedCards(next);
}

export function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function getDailyHighlightCount() {
  const today = localDateKey();
  if (hasChromeLocal()) {
    return new Promise((resolve) => {
      chrome.storage.local.get({ [DAILY_COUNT_KEY]: { date: today, count: 0 } }, (items) => {
        const entry = items?.[DAILY_COUNT_KEY];
        resolve(entry?.date === today ? Number(entry.count) || 0 : 0);
      });
    });
  }

  try {
    const raw = globalThis.localStorage?.getItem(DAILY_COUNT_KEY);
    const entry = raw ? JSON.parse(raw) : null;
    return entry?.date === today ? Number(entry.count) || 0 : 0;
  } catch {
    return 0;
  }
}

export async function incrementDailyHighlightCount(delta) {
  const today = localDateKey();
  const current = await getDailyHighlightCount();
  const nextEntry = { date: today, count: current + Math.max(0, delta) };

  if (hasChromeLocal()) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [DAILY_COUNT_KEY]: nextEntry }, () => resolve(nextEntry.count));
    });
  }

  try {
    globalThis.localStorage?.setItem(DAILY_COUNT_KEY, JSON.stringify(nextEntry));
  } catch {
    // Ignore storage quota / private mode errors
  }
  return nextEntry.count;
}

export async function getPausedUntil(now = Date.now()) {
  let rawValue = 0;
  if (hasChromeLocal()) {
    rawValue = await new Promise((resolve) => {
      chrome.storage.local.get({ [PAUSED_UNTIL_KEY]: 0 }, (items) => {
        resolve(Number(items?.[PAUSED_UNTIL_KEY]) || 0);
      });
    });
  } else {
    try {
      rawValue = Number(globalThis.localStorage?.getItem(PAUSED_UNTIL_KEY) || 0) || 0;
    } catch {
      rawValue = 0;
    }
  }
  return rawValue > now ? rawValue : 0;
}

export async function setPausedUntil(timestampMs) {
  const value = Math.max(0, Number(timestampMs) || 0);
  if (hasChromeLocal()) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [PAUSED_UNTIL_KEY]: value }, () => resolve(value));
    });
  }
  try {
    globalThis.localStorage?.setItem(PAUSED_UNTIL_KEY, String(value));
  } catch {
    // Ignore storage errors
  }
  return value;
}

export async function clearAllUserData() {
  if (hasChromeSync()) {
    await new Promise((resolve) => chrome.storage.sync.clear(resolve));
  }
  if (hasChromeLocal()) {
    await new Promise((resolve) => chrome.storage.local.clear(resolve));
  }
  try {
    for (const key of [STORAGE_KEY, SAVED_CARDS_KEY, DAILY_COUNT_KEY, PAUSED_UNTIL_KEY, KNOWN_WORDS_KEY]) {
      globalThis.localStorage?.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

async function readKnownWordsMap() {
  if (hasChromeLocal()) {
    return new Promise((resolve) => {
      chrome.storage.local.get({ [KNOWN_WORDS_KEY]: {} }, (items) => {
        const map = items?.[KNOWN_WORDS_KEY];
        resolve(map && typeof map === "object" ? map : {});
      });
    });
  }
  try {
    const raw = globalThis.localStorage?.getItem(KNOWN_WORDS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeKnownWordsMap(map) {
  if (hasChromeLocal()) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KNOWN_WORDS_KEY]: map }, () => resolve(map));
    });
  }
  try {
    globalThis.localStorage?.setItem(KNOWN_WORDS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
  return map;
}

export async function getKnownWords(language) {
  const lang = (language || "ja").trim().toLowerCase();
  const map = await readKnownWordsMap();
  return Array.isArray(map[lang]) ? map[lang] : [];
}

export async function addKnownWord(language, phrase) {
  const lang = (language || "ja").trim().toLowerCase();
  const normalized = (phrase || "").trim().toLowerCase();
  if (!normalized) return getKnownWords(lang);
  const map = await readKnownWordsMap();
  const list = Array.isArray(map[lang]) ? map[lang] : [];
  if (!list.includes(normalized)) {
    map[lang] = [...list, normalized];
    await writeKnownWordsMap(map);
  }
  return map[lang];
}

export async function removeKnownWord(language, phrase) {
  const lang = (language || "ja").trim().toLowerCase();
  const normalized = (phrase || "").trim().toLowerCase();
  const map = await readKnownWordsMap();
  const list = Array.isArray(map[lang]) ? map[lang] : [];
  map[lang] = list.filter((w) => w !== normalized);
  await writeKnownWordsMap(map);
  return map[lang];
}
