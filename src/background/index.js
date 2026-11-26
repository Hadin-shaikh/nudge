import { getCards, explainCard } from "../ai/index.js";

const CARD_CACHE = new Map();
const IN_FLIGHT = new Map();
const MAX_CACHE_ENTRIES = 60;
const STORAGE_CACHE_KEY = "nudge_card_cache";
const CACHE_MIGRATION_KEY = "nudge_cache_v3_migrated";
let storageCacheLoaded = false;

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(typeof text === "string" ? text : "");
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function makeCacheKey(text, settings) {
  const lang = settings?.language || "ja";
  const level = settings?.level || "Beginner";
  const focus = settings?.focus || "All";
  const count = Math.min(
    20,
    Math.max(1, Number(settings?.batchCount) || Number(settings?.highlightsPerPage) || 5)
  );
  const hash = await sha256Hex(text);
  return `v3:${lang}:${level}:${focus}:${count}:${hash}`;
}

async function ensureStorageCacheLoaded() {
  if (storageCacheLoaded) return;
  storageCacheLoaded = true;
  try {
    const migration = await chrome.storage.local.get({ [CACHE_MIGRATION_KEY]: false });
    if (!migration?.[CACHE_MIGRATION_KEY]) {
      await chrome.storage.local.remove(STORAGE_CACHE_KEY);
      await chrome.storage.local.set({ [CACHE_MIGRATION_KEY]: true });
      return;
    }

    const data = await chrome.storage.local.get({ [STORAGE_CACHE_KEY]: {} });
    const map = data?.[STORAGE_CACHE_KEY] || {};
    for (const [k, v] of Object.entries(map)) {
      if (k.startsWith("v3:") && Array.isArray(v)) CARD_CACHE.set(k, v);
    }
  } catch {
    // Ignore storage read/migration errors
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

if (typeof chrome !== "undefined" && chrome?.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === "GET_CARDS") {
      const text = typeof message.text === "string" ? message.text : "";

      makeCacheKey(text, message.settings)
        .then((cacheKey) => getOrGenerateCards(text, message.settings, cacheKey))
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
}
