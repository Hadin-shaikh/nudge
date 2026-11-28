import {
  getCards,
  explainCard,
  translateSelection,
  generateTestPrompt,
  evaluateTestAnswer,
} from "../ai/index.js";
import { ensureAppCheck } from "../ai/firebase.js";

const CARD_CACHE = new Map();
const IN_FLIGHT = new Map();
const MAX_CACHE_ENTRIES = 80;
const STORAGE_CACHE_KEY = "nudge_card_cache";
const CACHE_MIGRATION_KEY = "nudge_cache_v5_migrated";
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
  const knownList = Array.isArray(settings?.knownWords)
    ? [...new Set(settings.knownWords.map((w) => String(w).trim().toLowerCase()).filter(Boolean))].sort()
    : [];
  if (knownList.length > 0) {
    const knownSig = (await sha256Hex(knownList.join("\n"))).slice(0, 12);
    return `v6:${lang}:${level}:${focus}:${count}:${knownSig}:${hash}`;
  }
  return `v6:${lang}:${level}:${focus}:${count}:${hash}`;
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
      if ((k.startsWith("v5:") || k.startsWith("sel:") || k.startsWith("explain:")) && v) {
        CARD_CACHE.set(k, v);
      }
    }
  } catch {
    // Ignore storage read/migration errors
  }
}

async function getCachedValue(cacheKey) {
  if (CARD_CACHE.has(cacheKey)) {
    return CARD_CACHE.get(cacheKey);
  }
  await ensureStorageCacheLoaded();
  return CARD_CACHE.get(cacheKey) || null;
}

async function setCachedValue(cacheKey, value) {
  if (CARD_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = CARD_CACHE.keys().next().value;
    CARD_CACHE.delete(oldestKey);
  }
  CARD_CACHE.set(cacheKey, value);
  try {
    const plain = Object.fromEntries(CARD_CACHE.entries());
    await chrome.storage.local.set({ [STORAGE_CACHE_KEY]: plain });
  } catch {
    // Ignore storage write errors
  }
}

async function dedupeAndCache(cacheKey, routeName, fn) {
  const t0 = performance.now();
  const cached = await getCachedValue(cacheKey);
  if (cached) {
    console.log(`[Nudge perf] route=${routeName} cacheHit=true totalMs=${Math.round(performance.now() - t0)}`);
    return cached;
  }

  if (IN_FLIGHT.has(cacheKey)) {
    return IN_FLIGHT.get(cacheKey);
  }

  const promise = (async () => {
    const result = await fn();
    await setCachedValue(cacheKey, result);
    console.log(`[Nudge perf] route=${routeName} cacheHit=false totalMs=${Math.round(performance.now() - t0)}`);
    return result;
  })().finally(() => {
    IN_FLIGHT.delete(cacheKey);
  });

  IN_FLIGHT.set(cacheKey, promise);
  return promise;
}

async function getOrGenerateCards(text, settings, cacheKey) {
  return dedupeAndCache(cacheKey, "GET_CARDS", () => getCards(text, settings));
}

if (typeof chrome !== "undefined" && chrome?.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === "GET_CARDS") {
      try {
        const text = typeof message.text === "string" ? message.text : "";
        makeCacheKey(text, message.settings)
          .then((cacheKey) => getOrGenerateCards(text, message.settings, cacheKey))
          .then((cards) => sendResponse({ ok: true, cards }))
          .catch((error) => {
            console.log("[Nudge BG] GET_CARDS failed", error?.message);
            sendResponse({ ok: false, error: error?.message || "Failed to generate cards." });
          });
      } catch (error) {
        sendResponse({ ok: false, error: error?.message || "Failed to generate cards." });
      }
      return true;
    }

    if (message.type === "EXPLAIN_CARD") {
      try {
        const lang = message.settings?.language || "ja";
        const level = message.settings?.level || "Beginner";
        const phraseKey = (message.card?.phrase || "").trim().toLowerCase();
        const explainKey = `explain:v2:${lang}:${level}:${phraseKey}`;
        dedupeAndCache(explainKey, "EXPLAIN_CARD", () => explainCard(message.card, message.settings))
          .then((result) => sendResponse({ ok: true, ...result }))
          .catch((error) => {
            console.log("[Nudge BG] EXPLAIN_CARD failed", error?.message);
            sendResponse({ ok: false, error: error?.message || "Failed to explain card." });
          });
      } catch (error) {
        sendResponse({ ok: false, error: error?.message || "Failed to explain card." });
      }
      return true;
    }

    if (message.type === "TRANSLATE_SELECTION") {
      try {
        const lang = message.settings?.language || "ja";
        const level = message.settings?.level || "Beginner";
        const norm = (message.phrase || "").trim().toLowerCase();
        const selKey = `sel:v2:${lang}:${level}:${norm}`;
        dedupeAndCache(selKey, "TRANSLATE_SELECTION", () =>
          translateSelection(message.phrase, message.context, message.settings)
        )
          .then((card) => sendResponse({ ok: true, card }))
          .catch((error) => {
            sendResponse({ ok: false, error: error?.message || "Failed to translate selection." });
          });
      } catch (error) {
        sendResponse({ ok: false, error: error?.message || "Failed to translate selection." });
      }
      return true;
    }

    if (message.type === "GENERATE_TEST_PROMPT") {
      const t0 = performance.now();
      try {
        generateTestPrompt(message.settings, message.options)
          .then((result) => {
            console.log(`[Nudge perf] route=GENERATE_TEST_PROMPT totalMs=${Math.round(performance.now() - t0)}`);
            sendResponse({ ok: true, ...result });
          })
          .catch((error) => {
            sendResponse({ ok: false, error: error?.message || "Failed to generate prompt." });
          });
      } catch (error) {
        sendResponse({ ok: false, error: error?.message || "Failed to generate prompt." });
      }
      return true;
    }

    if (message.type === "EVALUATE_TEST") {
      const t0 = performance.now();
      evaluateTestAnswer(message.promptText, message.userAnswer, message.settings, message.options)
        .then((result) => {
          console.log(`[Nudge perf] route=EVALUATE_TEST totalMs=${Math.round(performance.now() - t0)}`);
          sendResponse({ ok: true, ...result });
        })
        .catch((error) => {
          sendResponse({ ok: false, error: error?.message || "Failed to evaluate answer." });
        });
      return true;
    }

    return false;
  });

  ensureAppCheck().catch(() => {});

  const syncNudgeAction = async () => {
    try {
      const data = await chrome.storage.sync.get({ nudge_settings: {} });
      const s = data?.nudge_settings || {};
      const lang = String(s.language || "ja").toUpperCase();
      const level = s.level || "Beginner";
      await chrome.action.setTitle({ title: `Nudge · ${lang} (${level})` });
    } catch {
      // Ignore action title sync errors
    }
  };

  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area === "sync" && changes.nudge_settings) syncNudgeAction();
  });
  chrome.runtime.onInstalled?.addListener(syncNudgeAction);
  chrome.runtime.onStartup?.addListener(syncNudgeAction);
  syncNudgeAction();
}
