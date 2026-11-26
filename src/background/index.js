import { getCards, explainCard } from "../ai/index.js";

const CARD_CACHE = new Map();
const IN_FLIGHT = new Map();
const MAX_CACHE_ENTRIES = 60;
const STORAGE_CACHE_KEY = "nudge_card_cache";
let storageCacheLoaded = false;

function makeCacheKey(text, settings) {
  const lang = settings?.language || "ja";
  const level = settings?.level || "Beginner";
  const focus = settings?.focus || "All";
  const count = Math.min(20, Math.max(1, Number(settings?.batchCount) || Number(settings?.highlightsPerPage) || 5));
  return `v2:${lang}:${level}:${focus}:${count}:${text.slice(0, 200)}`;
}

async function ensureStorageCacheLoaded() {
  if (storageCacheLoaded) return;
  storageCacheLoaded = true;
  try {
    const data = await chrome.storage.local.get({ [STORAGE_CACHE_KEY]: {} });
    const map = data?.[STORAGE_CACHE_KEY] || {};
    for (const [k, v] of Object.entries(map)) {
      if (Array.isArray(v)) CARD_CACHE.set(k, v);
    }
  } catch {
    // Ignore storage read errors
  }
}

async function getCachedCards(cacheKey) {
  if (CARD_CACHE.has(cacheKey)) {
    return CARD_CACHE.get(cacheKey);
  }
  await ensureStorageCacheLoaded();
  return CARD_CACHE.get(cacheKey) || null;
}

async function setCachedCards(cacheKey, cards) {
  if (CARD_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = CARD_CACHE.keys().next().value;
    CARD_CACHE.delete(oldestKey);
  }
  CARD_CACHE.set(cacheKey, cards);
  try {
    const plain = Object.fromEntries(CARD_CACHE.entries());
    await chrome.storage.local.set({ [STORAGE_CACHE_KEY]: plain });
  } catch {
    // Ignore storage write errors
  }
}

async function getOrGenerateCards(text, settings, cacheKey) {
  const cached = await getCachedCards(cacheKey);
  if (cached) {
    console.log("[Nudge BG] GET_CARDS cache hit", { cardCount: cached.length });
    return cached;
  }

  if (IN_FLIGHT.has(cacheKey)) {
    return IN_FLIGHT.get(cacheKey);
  }

  const promise = (async () => {
    console.log("[Nudge BG] GET_CARDS received", {
      textLength: text.length,
      language: settings?.language,
      level: settings?.level,
    });
    const cards = await getCards(text, settings);
    await setCachedCards(cacheKey, cards);
    console.log("[Nudge BG] GET_CARDS returning", { cardCount: cards.length });
    return cards;
  })().finally(() => {
    IN_FLIGHT.delete(cacheKey);
  });

  IN_FLIGHT.set(cacheKey, promise);
  return promise;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === "GET_CARDS") {
    const text = typeof message.text === "string" ? message.text : "";
    const cacheKey = makeCacheKey(text, message.settings);

    getOrGenerateCards(text, message.settings, cacheKey)
      .then((cards) => sendResponse({ ok: true, cards }))
      .catch((error) => {
        console.log("[Nudge BG] GET_CARDS failed", error?.message);
        sendResponse({ ok: false, error: error?.message || "Failed to generate cards." });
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
