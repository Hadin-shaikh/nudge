import { getCards, explainCard } from "../ai/index.js";

const CARD_CACHE = new Map();
const MAX_CACHE_ENTRIES = 40;
const STORAGE_CACHE_KEY = "nudge_card_cache";

function makeCacheKey(text, settings) {
  const lang = settings?.language || "ja";
  const level = settings?.level || "Beginner";
  const focus = settings?.focus || "All";
  const count = Math.min(20, Math.max(1, Number(settings?.batchCount) || Number(settings?.highlightsPerPage) || 5));
  return `${lang}:${level}:${focus}:${count}:${text.slice(0, 200)}`;
}

async function getCachedCards(cacheKey) {
  if (CARD_CACHE.has(cacheKey)) {
    return CARD_CACHE.get(cacheKey);
  }
  try {
    const data = await chrome.storage.local.get({ [STORAGE_CACHE_KEY]: {} });
    const map = data?.[STORAGE_CACHE_KEY] || {};
    if (Array.isArray(map[cacheKey])) {
      CARD_CACHE.set(cacheKey, map[cacheKey]);
      return map[cacheKey];
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

async function setCachedCards(cacheKey, cards) {
  if (CARD_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = CARD_CACHE.keys().next().value;
    CARD_CACHE.delete(oldestKey);
  }
  CARD_CACHE.set(cacheKey, cards);
  try {
    const data = await chrome.storage.local.get({ [STORAGE_CACHE_KEY]: {} });
    const map = data?.[STORAGE_CACHE_KEY] || {};
    map[cacheKey] = cards;
    const keys = Object.keys(map);
    if (keys.length > MAX_CACHE_ENTRIES) {
      delete map[keys[0]];
    }
    await chrome.storage.local.set({ [STORAGE_CACHE_KEY]: map });
  } catch {
    // Ignore storage write errors
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === "GET_CARDS") {
    const text = typeof message.text === "string" ? message.text : "";
    const cacheKey = makeCacheKey(text, message.settings);

    getCachedCards(cacheKey).then((cached) => {
      if (cached) {
        console.log("[Nudge BG] GET_CARDS cache hit", { cardCount: cached.length });
        sendResponse({ ok: true, cards: cached });
        return;
      }

      console.log("[Nudge BG] GET_CARDS received", {
        textLength: text.length,
        language: message.settings?.language,
        level: message.settings?.level,
      });

      getCards(text, message.settings)
        .then(async (cards) => {
          await setCachedCards(cacheKey, cards);
          console.log("[Nudge BG] GET_CARDS returning", { cardCount: cards.length });
          sendResponse({ ok: true, cards });
        })
        .catch((error) => {
          console.log("[Nudge BG] GET_CARDS failed", error?.message);
          sendResponse({ ok: false, error: error?.message || "Failed to generate cards." });
        });
    });
    return true;
  }

  if (message.type === "EXPLAIN_CARD") {
    console.log("[Nudge BG] EXPLAIN_CARD received", { phrase: message.card?.phrase });
    explainCard(message.card, message.settings)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => {
        console.log("[Nudge BG] EXPLAIN_CARD failed", error?.message);
        sendResponse({ ok: false, error: error?.message || "Failed to explain card." });
      });
    return true;
  }

  return false;
});
