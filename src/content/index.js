import { THEMES } from "../shared/themes.js";
import { isEnglishText } from "../shared/languageDetect.js";
import { canSpeakLanguage, speakText } from "../shared/speech.js";
import {
  getSettings,
  saveSettings,
  normalizeDomain,
  getSavedCards,
  saveCard,
  removeSavedCard,
  makeCardId,
  getDailyHighlightCount,
  incrementDailyHighlightCount,
  getPausedUntil,
  getKnownWords,
  addKnownWord,
  removeKnownWord,
} from "../shared/storage.js";

if (!window.__nudgeContentLoaded) {
  window.__nudgeContentLoaded = true;
}

const HOST_ID = "nudge-shadow-host";
const MARK_ATTR = "data-nudge-mark";
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "CODE", "PRE", "MARK"]);
const THEME_SLUGS = {
  ja: "japanese",
  japanese: "japanese",
  fr: "french",
  french: "french",
  de: "german",
  german: "german",
  it: "italian",
  italian: "italian",
  es: "spanish",
  spanish: "spanish",
  ko: "korean",
  korean: "korean",
  zh: "chinese",
  chinese: "chinese",
  mandarin: "chinese",
  "mandarin chinese": "chinese",
  pt: "portuguese",
  portuguese: "portuguese",
  ar: "arabic",
  arabic: "arabic",
  hi: "hindi",
  hindi: "hindi",
  ru: "russian",
  russian: "russian",
  nl: "dutch",
  dutch: "dutch",
  el: "greek",
  greek: "greek",
  tr: "turkish",
  turkish: "turkish",
  sa: "sanskrit",
  sanskrit: "sanskrit",
};

function getThemeSlug(langIdOrName) {
  const key = String(langIdOrName || "").trim().toLowerCase();
  return THEME_SLUGS[key] || "japanese";
}

async function sendRuntimeMessage(payload) {
  if (typeof chrome === "undefined" || !chrome?.runtime?.id || !chrome?.runtime?.sendMessage) {
    throw new Error("Nudge was updated — refresh this tab to continue.");
  }

  const attempt = () => chrome.runtime.sendMessage(payload);

  try {
    return await attempt();
  } catch (err) {
    const msg = String(err?.message || err || "");
    if (/context invalidated/i.test(msg) || !chrome?.runtime?.id) {
      throw new Error("Nudge was updated — refresh this tab to continue.");
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
    try {
      return await attempt();
    } catch (retryErr) {
      const retryMsg = String(retryErr?.message || retryErr || "");
      if (/context invalidated/i.test(retryMsg) || !chrome?.runtime?.id) {
        throw new Error("Nudge was updated — refresh this tab to continue.");
      }
      throw new Error("Could not reach Nudge background worker.");
    }
  }
}
const PRIVATE_HOST_PATTERNS = [
  /(^|\.)mail\.google\.com$/,
  /(^|\.)outlook\.live\.com$/,
  /(^|\.)outlook\.office\.com$/,
  /(^|\.)mail\.yahoo\.com$/,
  /(^|\.)proton\.me$/,
  /(^|\.)web\.whatsapp\.com$/,
  /(^|\.)discord\.com$/,
  /(^|\.)slack\.com$/,
  /(^|\.)docs\.google\.com$/,
  /(^|\.)drive\.google\.com$/,
];

function isPrivatePage() {
  const hostName = window.location.hostname.toLowerCase();
  return (
    PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(hostName)) ||
    /(^|[.-])(bank|banking|wallet|patient|medical|health)([.-]|$)/i.test(hostName) ||
    Boolean(document.querySelector('input[type="password"]'))
  );
}

const currentDomain = normalizeDomain(window.location.hostname);

let currentSettings = null;
let pausedUntil = 0;
let knownPhrases = new Set();
let isSavingCard = false;
let savedIds = new Set();
let cardsById = new Map();
let markCounter = 0;
let activeMarkEl = null;
let hideTimer = null;
let toastTimer = null;
let scanTimer = null;
let lastScannedSignature = "";
let isScanning = false;
let pendingRescan = false;
let pendingRescanForce = false;
let countedThisPage = false;

let shadowRoot = null;
let cardEl = null;
let toastEl = null;
let selectionBtn = null;
let pendingSelection = null;

function getThemeVars(languageId) {
  return (THEMES[languageId] || THEMES.ja).vars;
}

function ensureShadowHost() {
  let host = document.getElementById(HOST_ID);
  if (host && shadowRoot) return;

  host = document.createElement("div");
  host.id = HOST_ID;
  shadowRoot = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      all: initial;
      --accent: #6B1A2B;
      --tint: #EFD6D0;
      --secondary: #541321;
      --pattern: none;
      --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    }

    .nudge-card {
      position: fixed;
      overflow: hidden;
      isolation: isolate;
      z-index: 2147483647;
      width: 344px;
      max-width: calc(100vw - 24px);
      background: #FDF5F2;
      color: #3A2028;
      border-radius: 14px;
      padding: 15px 16px 14px;
      box-shadow:
        0 0 0 1px rgba(58, 32, 40, 0.12),
        0 10px 28px -6px rgba(58, 32, 40, 0.18),
        0 2px 6px 0 rgba(58, 32, 40, 0.06);
      opacity: 0;
      transform: translateY(6px) scale(0.97);
      will-change: opacity, transform;
      pointer-events: none;
      transition: opacity 160ms var(--ease-out), transform 160ms var(--ease-out);
    }

    .nudge-card-bg {
      position: absolute;
      inset: 0;
      z-index: -1;
      pointer-events: none;
      background-image: var(--nudge-heritage-bg, none);
      background-size: cover;
      background-position: center;
      opacity: 0.22;
    }

    .nudge-card::before {
      content: "";
      position: absolute;
      inset: 0;
      z-index: -1;
      pointer-events: none;
      background: linear-gradient(
        155deg,
        rgba(255, 250, 246, 0.88) 0%,
        rgba(255, 250, 246, 0.78) 55%,
        rgba(255, 250, 246, 0.86) 100%
      );
    }

    .nudge-card.open {
      opacity: 1;
      transform: translateY(0) scale(1);
      pointer-events: auto;
    }

    .nudge-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 4px;
    }

    .nudge-phrase {
      margin: 0;
      font-size: 0.78rem;
      font-weight: 600;
      letter-spacing: 0.01em;
      color: #5c646d;
    }

    .nudge-translation {
      margin: 0 0 10px;
      font-size: 1.18rem;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: var(--accent);
      line-height: 1.25;
    }

    .nudge-badge {
      flex-shrink: 0;
      font-size: 0.68rem;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--tint);
      color: var(--accent);
      border: 1px solid rgba(15, 23, 42, 0.06);
    }

    .nudge-section-label {
      display: inline-block;
      font-size: 0.68rem;
      font-weight: 650;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--accent);
      margin-right: 5px;
    }

    .nudge-why {
      margin: 0 0 6px;
      font-size: 0.82rem;
      line-height: 1.45;
      color: #1b1f23;
    }

    .nudge-rule {
      margin: 0 0 10px;
      padding: 7px 10px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.78);
      backdrop-filter: blur(4px);
      font-size: 0.79rem;
      line-height: 1.45;
      color: #3a4149;
    }

    .nudge-example {
      margin: 0 0 12px;
      padding: 8px 10px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.78);
      backdrop-filter: blur(4px);
      font-size: 0.83rem;
      font-weight: 500;
      color: #1b1f23;
      border-left: 2px solid var(--accent);
    }

    .nudge-example-tr {
      display: block;
      margin-top: 3px;
      font-size: 0.77rem;
      font-weight: 400;
      color: #5c646d;
    }

    .nudge-explain-box {
      margin: 0 0 12px;
      padding: 9px 10px;
      border-radius: 8px;
      background: #f6f7f8;
      font-size: 0.8rem;
      line-height: 1.48;
      color: #2b3137;
    }

    .nudge-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .nudge-btn-group {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .nudge-btn {
      border: none;
      border-radius: 8px;
      background: var(--accent);
      color: #ffffff;
      font-family: inherit;
      font-size: 0.78rem;
      font-weight: 550;
      padding: 6px 10px;
      cursor: pointer;
      transition: background-color 150ms var(--ease-out), transform 140ms var(--ease-out);
    }

    .nudge-btn.secondary {
      background: var(--tint);
      color: var(--accent);
      border: 1px solid rgba(15, 23, 42, 0.08);
    }

    .nudge-btn.secondary.saved {
      background: var(--accent);
      color: #ffffff;
      border-color: var(--accent);
    }

    .nudge-btn:active:not(:disabled) {
      transform: scale(0.97);
    }

    .nudge-btn:disabled {
      opacity: 0.65;
      cursor: wait;
    }

    .nudge-link {
      border: none;
      background: transparent;
      color: #5c646d;
      font-family: inherit;
      font-size: 0.75rem;
      cursor: pointer;
      padding: 4px 2px;
      text-decoration: underline;
      text-underline-offset: 2px;
      transition: color 150ms var(--ease-out);
    }

    .nudge-toast {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 14px;
      border-radius: 11px;
      background: #1b1f23;
      color: #ffffff;
      font-size: 0.84rem;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
      transition: opacity 170ms var(--ease-out), transform 170ms var(--ease-out);
    }

    .nudge-toast.open {
      opacity: 1;
      transform: translateY(0);
      pointer-events: auto;
    }

    .nudge-undo-btn {
      border: none;
      background: var(--tint);
      color: var(--accent);
      font-family: inherit;
      font-size: 0.78rem;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 6px;
      cursor: pointer;
      transition: transform 140ms var(--ease-out);
    }

    .nudge-undo-btn:active {
      transform: scale(0.97);
    }

    .nudge-btn:focus-visible,
    .nudge-link:focus-visible,
    .nudge-undo-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .nudge-selection-btn {
      position: fixed;
      z-index: 2147483647;
      width: 34px;
      height: 34px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 2px solid #ffffff;
      border-radius: 50%;
      background: var(--accent);
      color: #ffffff;
      font-family: "Noto Sans SC", "Hiragino Sans", "Yu Gothic", system-ui, sans-serif;
      font-size: 17px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.22);
      transition: transform 140ms ease, background-color 150ms var(--ease-out);
    }
    .nudge-selection-btn[hidden] {
      display: none;
    }
    .nudge-selection-btn:hover {
      transform: translateY(-1px) scale(1.06);
    }
    .nudge-selection-btn:active {
      transform: scale(0.95);
    }

    @media (hover: hover) and (pointer: fine) {
      .nudge-btn:not(.secondary):hover:not(:disabled) {
        background: var(--secondary);
      }

      .nudge-link:hover {
        color: #1b1f23;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .nudge-card,
      .nudge-toast,
      .nudge-btn,
      .nudge-undo-btn,
      .nudge-link {
        transition-duration: 0.01ms !important;
      }
    }
  `;

  cardEl = document.createElement("div");
  cardEl.className = "nudge-card";
  cardEl.setAttribute("role", "dialog");
  cardEl.addEventListener("mouseenter", () => clearTimeout(hideTimer));
  cardEl.addEventListener("mouseleave", scheduleHideCard);

  toastEl = document.createElement("div");
  toastEl.className = "nudge-toast";
  toastEl.setAttribute("role", "status");

  selectionBtn = document.createElement("button");
  selectionBtn.type = "button";
  selectionBtn.className = "nudge-selection-btn";
  selectionBtn.textContent = "文";
  selectionBtn.title = "Translate with Nudge";
  selectionBtn.setAttribute("aria-label", "Translate with Nudge");
  selectionBtn.hidden = true;
  selectionBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  selectionBtn.addEventListener("mouseup", (e) => e.stopPropagation());
  selectionBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    handleSelectionTranslate();
  });

  shadowRoot.append(style, cardEl, toastEl, selectionBtn);
  document.documentElement.appendChild(host);
  applyShadowTheme(currentSettings?.language || "ja");
}

function applyShadowTheme(languageId) {
  const vars = getThemeVars(languageId);
  const host = document.getElementById(HOST_ID);
  if (host) {
    for (const [k, v] of Object.entries(vars)) {
      host.style.setProperty(k, v);
    }
  }
  document.documentElement.style.setProperty("--nudge-accent", vars["--accent"]);
  document.documentElement.style.setProperty("--nudge-tint", vars["--tint"]);
}

function scheduleHideCard() {
  if (isSavingCard) return;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (isSavingCard) return;
    if (cardEl) cardEl.classList.remove("open");
    activeMarkEl = null;
  }, 180);
}

function positionCardNearRect(rect) {
  const cardWidth = 344;
  const margin = 12;

  let left = rect.left;
  if (left + cardWidth > window.innerWidth - margin) {
    left = Math.max(margin, window.innerWidth - cardWidth - margin);
  }
  left = Math.max(margin, left);

  const spaceBelow = window.innerHeight - rect.bottom;
  const placeAbove = spaceBelow < 240 && rect.top > 240;

  if (placeAbove) {
    cardEl.style.top = "auto";
    cardEl.style.bottom = `${window.innerHeight - rect.top + 8}px`;
    cardEl.style.transformOrigin = "bottom left";
  } else {
    cardEl.style.bottom = "auto";
    cardEl.style.top = `${Math.min(window.innerHeight - 180, rect.bottom + 8)}px`;
    cardEl.style.transformOrigin = "top left";
  }
  cardEl.style.left = `${left}px`;
}

function openCardForMark(markEl) {
  const id = markEl.getAttribute("data-nudge-id");
  const card = cardsById.get(id);
  if (!card) return;
  openCardForData(card, markEl.getBoundingClientRect(), markEl);
}

function openCardForData(card, rect, markEl = null) {
  ensureShadowHost();
  clearTimeout(hideTimer);
  activeMarkEl = markEl;

  cardEl.innerHTML = "";

  const head = document.createElement("div");
  head.className = "nudge-card-head";

  const phrase = document.createElement("p");
  phrase.className = "nudge-phrase";
  phrase.textContent = card.phrase;

  const badge = document.createElement("span");
  badge.className = "nudge-badge";
  badge.textContent = card.source || "On-Device";

  head.append(phrase, badge);

  const translation = document.createElement("h3");
  translation.className = "nudge-translation";
  translation.textContent = card.translation;

  const why = document.createElement("p");
  why.className = "nudge-why";
  if (card.why) {
    const whyLabel = document.createElement("span");
    whyLabel.className = "nudge-section-label";
    whyLabel.textContent = "Why";
    why.append(whyLabel, document.createTextNode(card.why));
  } else {
    why.hidden = true;
  }

  const rule = document.createElement("p");
  rule.className = "nudge-rule";
  if (card.rule) {
    const ruleLabel = document.createElement("span");
    ruleLabel.className = "nudge-section-label";
    ruleLabel.textContent = "Rule";
    rule.append(ruleLabel, document.createTextNode(card.rule));
  } else {
    rule.hidden = true;
  }

  const example = document.createElement("p");
  example.className = "nudge-example";
  if (card.example) {
    example.textContent = card.example;
    if (card.exampleTranslation) {
      const exampleTr = document.createElement("span");
      exampleTr.className = "nudge-example-tr";
      exampleTr.textContent = card.exampleTranslation;
      example.appendChild(exampleTr);
    }
  } else {
    example.hidden = true;
  }

  const explainBox = document.createElement("p");
  explainBox.className = "nudge-explain-box";
  explainBox.hidden = true;

  const actions = document.createElement("div");
  actions.className = "nudge-actions";

  const btnGroup = document.createElement("div");
  btnGroup.className = "nudge-btn-group";

  if (canSpeakLanguage("en")) {
    const speakWordBtn = document.createElement("button");
    speakWordBtn.type = "button";
    speakWordBtn.className = "nudge-btn secondary";
    speakWordBtn.textContent = "Speak word";
    speakWordBtn.addEventListener("click", () => {
      speakWordBtn.textContent = "Speaking…";
      speakText(card.phrase, "en", () => {
        speakWordBtn.textContent = "Speak word";
      });
    });
    btnGroup.appendChild(speakWordBtn);
  }

  if (canSpeakLanguage(currentSettings?.language)) {
    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "nudge-btn secondary";
    speakBtn.textContent = "Speak";
    speakBtn.addEventListener("click", () => {
      speakBtn.textContent = "Speaking…";
      speakText(`${card.translation}. ${card.example}`, currentSettings?.language, () => {
        speakBtn.textContent = "Speak";
      });
    });
    btnGroup.appendChild(speakBtn);
  }

  const cardStorageId = makeCardId(card, currentSettings?.language || "");
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "nudge-btn secondary";
  const updateSaveBtn = (isSaved) => {
    saveBtn.textContent = isSaved ? "Saved ✓" : "Save";
    saveBtn.classList.toggle("saved", isSaved);
  };
  updateSaveBtn(savedIds.has(cardStorageId));

  saveBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(hideTimer);
  });

  saveBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(hideTimer);
    isSavingCard = true;
    saveBtn.disabled = true;
    try {
      const isSaved = savedIds.has(cardStorageId);
      if (isSaved) {
        await removeSavedCard(cardStorageId);
        savedIds.delete(cardStorageId);
        updateSaveBtn(false);
      } else {
        await saveCard(
          {
            ...card,
            word: card.phrase,
            level: currentSettings?.level || "Beginner",
            sourceUrl: window.location.href,
          },
          currentSettings?.language || ""
        );
        savedIds.add(cardStorageId);
        updateSaveBtn(true);
      }
    } catch (err) {
      console.warn("[Nudge] Save card failed:", err?.message || err);
    } finally {
      isSavingCard = false;
      saveBtn.disabled = false;
    }
  });

  const explainBtn = document.createElement("button");
  explainBtn.type = "button";
  explainBtn.className = "nudge-btn";
  explainBtn.textContent = "Explain more";
  explainBtn.addEventListener("click", async () => {
    explainBtn.disabled = true;
    explainBtn.textContent = "Explaining…";
    try {
      const response = await sendRuntimeMessage({
        type: "EXPLAIN_CARD",
        card,
        settings: currentSettings,
      });
      if (response?.ok && response.text) {
        explainBox.textContent = response.text;
        explainBox.hidden = false;
        badge.textContent = response.source || "Cloud";
        explainBtn.textContent = "Explained";
      } else {
        explainBox.textContent = response?.error || "Could not load explanation.";
        explainBox.hidden = false;
        explainBtn.disabled = false;
        explainBtn.textContent = "Explain more";
      }
    } catch (err) {
      explainBox.textContent = err?.message || "Could not reach Nudge background worker.";
      explainBox.hidden = false;
      explainBtn.disabled = false;
      explainBtn.textContent = "Explain more";
    }
  });

  if (typeof card.onRetry === "function") {
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "nudge-btn secondary";
    retryBtn.textContent = "Retry";
    retryBtn.addEventListener("click", () => card.onRetry());
    btnGroup.appendChild(retryBtn);
  }

  btnGroup.append(saveBtn, explainBtn);

  const knowBtn = document.createElement("button");
  knowBtn.type = "button";
  knowBtn.className = "nudge-link";
  knowBtn.textContent = "Already know";
  knowBtn.addEventListener("click", async () => {
    const lang = currentSettings?.language || "ja";
    const phrase = (card.phrase || "").trim();
    if (!phrase) return;
    const list = await addKnownWord(lang, phrase);
    knownPhrases = new Set(list);
    unwrapPhraseMarks(phrase);
    cardEl.classList.remove("open");
    activeMarkEl = null;
    showKnownUndoToast(lang, phrase);
  });

  const blockLink = document.createElement("button");
  blockLink.type = "button";
  blockLink.className = "nudge-link";
  blockLink.textContent = "Not on this site";
  blockLink.addEventListener("click", async () => {
    await blockCurrentSite();
  });

  actions.append(btnGroup, knowBtn, blockLink);
  const bgLayer = document.createElement("div");
  bgLayer.className = "nudge-card-bg";
  bgLayer.setAttribute("aria-hidden", "true");
  try {
    const slug = getThemeSlug(currentSettings?.language);
    if (typeof chrome !== "undefined" && chrome?.runtime?.getURL) {
      cardEl.style.setProperty("--nudge-heritage-bg", `url("${chrome.runtime.getURL(`assets/heritage/${slug}.jpg`)}")`);
    }
  } catch (err) {
    console.warn("[Nudge] Hover card heritage image skipped:", err?.message || err);
  }
  cardEl.append(bgLayer, head, translation, why, rule, example, explainBox, actions);

  positionCardNearRect(rect);
  requestAnimationFrame(() => {
    cardEl.classList.add("open");
  });
}

async function translateAndShowSelection(phrase, context, rect) {
  openCardForData(
    {
      phrase,
      translation: "Translating…",
      why: "Looking up meaning in context…",
      rule: "",
      example: "",
      exampleTranslation: "",
      source: "Cloud",
    },
    rect,
    null
  );

  let settings = currentSettings || { language: "ja", level: "Beginner" };
  try {
    settings = currentSettings || (await getSettings());
    currentSettings = settings;
    const response = await sendRuntimeMessage({
      type: "TRANSLATE_SELECTION",
      phrase,
      context,
      settings,
    });
    if (response?.ok && response.card) {
      openCardForData(response.card, rect, null);
      return;
    }
    throw new Error(response?.error || "Translation service unavailable.");
  } catch (err) {
    openCardForData(
      {
        phrase,
        translation: "Translation unavailable",
        why: err?.message || "Could not reach Firebase AI translation. Check your connection or App Check.",
        rule: "",
        example: "",
        exampleTranslation: "",
        source: "Cloud",
        onRetry: () => translateAndShowSelection(phrase, context, rect),
      },
      rect,
      null
    );
  }
}

async function handleSelectionTranslate() {
  if (!pendingSelection || !selectionBtn) return;
  const { phrase, context, rect } = pendingSelection;
  pendingSelection = null;
  selectionBtn.hidden = true;
  selectionBtn.disabled = false;
  selectionBtn.textContent = "文";
  await translateAndShowSelection(phrase, context, rect);
}

function checkTextSelection() {
  if (
    !currentSettings?.consentGranted ||
    pausedUntil > Date.now() ||
    isPrivatePage() ||
    (currentDomain && currentSettings?.blockedSites?.includes(currentDomain))
  ) {
    if (selectionBtn) selectionBtn.hidden = true;
    pendingSelection = null;
    return;
  }
  const sel = window.getSelection();
  const text = sel ? sel.toString().replace(/\s+/g, " ").trim() : "";
  if (!text || text.length > 160 || !sel.rangeCount) {
    if (selectionBtn) selectionBtn.hidden = true;
    pendingSelection = null;
    return;
  }

  const activeEl = document.activeElement;
  if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
    if (selectionBtn) selectionBtn.hidden = true;
    return;
  }

  const range = sel.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return;

  const anchorText = range.startContainer?.textContent || "";
  ensureShadowHost();
  pendingSelection = { phrase: text, context: anchorText.slice(0, 220), rect };
  selectionBtn.style.left = `${Math.max(12, Math.min(window.innerWidth - 46, rect.left))}px`;
  selectionBtn.style.top = `${Math.max(12, rect.top - 42)}px`;
  selectionBtn.hidden = false;
}

document.addEventListener("mouseup", () => setTimeout(checkTextSelection, 20));
document.addEventListener("keyup", () => setTimeout(checkTextSelection, 20));

function showUndoToast(domain) {
  ensureShadowHost();
  clearTimeout(toastTimer);
  toastEl.innerHTML = "";

  const msg = document.createElement("span");
  msg.textContent = `Nudge paused on ${domain}`;

  const undoBtn = document.createElement("button");
  undoBtn.type = "button";
  undoBtn.className = "nudge-undo-btn";
  undoBtn.textContent = "Undo";
  undoBtn.addEventListener("click", async () => {
    clearTimeout(toastTimer);
    toastEl.classList.remove("open");
    const settings = await getSettings();
    const next = settings.blockedSites.filter((d) => d !== domain);
    await saveSettings({ blockedSites: next });
  });

  toastEl.append(msg, undoBtn);
  requestAnimationFrame(() => {
    toastEl.classList.add("open");
  });

  toastTimer = setTimeout(() => {
    toastEl.classList.remove("open");
  }, 5000);
}

function showKnownUndoToast(lang, phrase) {
  ensureShadowHost();
  clearTimeout(toastTimer);
  toastEl.innerHTML = "";

  const msg = document.createElement("span");
  msg.textContent = `Marked "${phrase}" as known`;

  const undoBtn = document.createElement("button");
  undoBtn.type = "button";
  undoBtn.className = "nudge-undo-btn";
  undoBtn.textContent = "Undo";
  undoBtn.addEventListener("click", async () => {
    clearTimeout(toastTimer);
    toastEl.classList.remove("open");
    const list = await removeKnownWord(lang, phrase);
    knownPhrases = new Set(list);
    scheduleRescan(true);
  });

  toastEl.append(msg, undoBtn);
  requestAnimationFrame(() => {
    toastEl.classList.add("open");
  });

  toastTimer = setTimeout(() => {
    toastEl.classList.remove("open");
  }, 5000);
}

function unwrapPhraseMarks(phrase) {
  const target = (phrase || "").trim().toLowerCase();
  if (!target) return;
  document.querySelectorAll(`mark[${MARK_ATTR}="true"]`).forEach((mark) => {
    if ((mark.textContent || "").trim().toLowerCase() === target) {
      const parent = mark.parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(mark.textContent || ""), mark);
        parent.normalize();
      }
    }
  });
}

async function blockCurrentSite() {
  if (!currentDomain) return;
  const settings = await getSettings();
  if (!settings.blockedSites.includes(currentDomain)) {
    await saveSettings({ blockedSites: [...settings.blockedSites, currentDomain] });
  }
}

function clearHighlights() {
  if (cardEl) cardEl.classList.remove("open");
  activeMarkEl = null;
  cardsById.clear();
  markCounter = 0;

  const marks = document.querySelectorAll(`mark[${MARK_ATTR}="true"]`);
  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) continue;
    parent.replaceChild(document.createTextNode(mark.textContent || ""), mark);
    parent.normalize();
  }
}

function injectMarkStyle() {
  if (document.getElementById("nudge-mark-style")) return;
  const style = document.createElement("style");
  style.id = "nudge-mark-style";
  style.textContent = `
    mark[data-nudge-mark="true"] {
      background-color: color-mix(in srgb, var(--nudge-accent, #6B1A2B) 16%, transparent);
      color: inherit;
      border-bottom: 2px solid var(--nudge-accent, #6B1A2B);
      border-radius: 4px;
      padding: 1px 4px;
      box-decoration-break: clone;
      -webkit-box-decoration-break: clone;
      cursor: pointer;
      transition: background-color 150ms cubic-bezier(0.23, 1, 0.32, 1);
    }
    mark[data-nudge-mark="true"]:hover {
      background-color: color-mix(in srgb, var(--nudge-accent, #6B1A2B) 26%, transparent);
    }
    mark[data-nudge-mark="true"]:focus-visible {
      outline: 2px solid var(--nudge-accent, #6B1A2B);
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      mark[data-nudge-mark="true"] {
        transition-duration: 0.01ms !important;
      }
    }
  `;
  document.head.appendChild(style);
}

const CHROME_EXCLUDE_SELECTOR =
  "nav, header, footer, aside, table, .infobox, .navbox, .sidebar, .hatnote, .mw-editsection, .reference, .toc, [role='navigation'], [role='banner'], [role='contentinfo'], #mw-navigation, #mw-panel, #nudge-shadow-host";

function getMainContentRoots() {
  const candidates = document.querySelectorAll(
    "main, article, #mw-content-text, [role='main'], #content, .mw-parser-output"
  );
  const roots = Array.from(candidates).filter(
    (el) => el.offsetParent !== null && !el.closest(CHROME_EXCLUDE_SELECTOR)
  );
  return roots.length > 0 ? roots : [document.body];
}

function extractVisibleText(targetChars = 1500) {
  const chunks = [];
  const ytSelectors = ["#title h1", "ytd-watch-metadata h1", "a#video-title"];
  for (const sel of ytSelectors) {
    for (const el of document.querySelectorAll(sel)) {
      const t = el.textContent?.trim();
      if (t && el.offsetParent !== null) chunks.push(t);
    }
  }

  const roots = getMainContentRoots();
  let totalLen = 0;
  for (const root of roots) {
    for (const el of root.querySelectorAll("p, li, blockquote, h2, h3")) {
      if (el.closest(CHROME_EXCLUDE_SELECTOR)) continue;
      const t = el.textContent?.trim();
      if (t && t.length > 30 && el.offsetParent !== null) {
        chunks.push(t);
        totalLen += t.length;
      }
      if (totalLen >= targetChars) break;
    }
    if (totalLen >= targetChars) break;
  }

  return [...new Set(chunks)].join("\n").slice(0, targetChars);
}

function splitTextIntoChunks(text, chunkSize = 650, maxChunks = 15) {
  const chunks = [];
  let idx = 0;
  while (idx < text.length && chunks.length < maxChunks) {
    let end = Math.min(text.length, idx + chunkSize);
    if (end < text.length) {
      const lastSpace = text.lastIndexOf(" ", end);
      if (lastSpace > idx + 250) end = lastSpace;
    }
    const slice = text.slice(idx, end).trim();
    if (slice.length > 40) chunks.push(slice);
    idx = end;
  }
  return chunks;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findPhraseMatchInRoots(roots, phrase) {
  const parts = phrase.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  const inner = parts.map(escapeRegExp).join("\\s+");
  const startBoundary = /^\w/.test(parts[0]) ? "\\b" : "";
  const endBoundary = /\w$/.test(parts[parts.length - 1]) ? "\\b" : "";
  const flexRegex = new RegExp(`${startBoundary}${inner}${endBoundary}`, "i");

  for (const root of roots) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !flexRegex.test(node.nodeValue)) {
          return NodeFilter.FILTER_REJECT;
        }
        const parent = node.parentElement;
        if (
          !parent ||
          SKIP_TAGS.has(parent.tagName) ||
          parent.closest(CHROME_EXCLUDE_SELECTOR)
        ) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    const node = walker.nextNode();
    if (node) {
      const m = flexRegex.exec(node.nodeValue);
      if (m) {
        return { node, idx: m.index, length: m[0].length };
      }
    }
  }
  return null;
}

function highlightCards(cards, maxHighlights, usedPhrases = new Set()) {
  injectMarkStyle();
  const roots = getMainContentRoots();
  let count = 0;

  for (let i = 0; i < cards.length && count < maxHighlights; i++) {
    const card = cards[i];
    const key = (card.phrase || "").trim().toLowerCase();
    if (!key || usedPhrases.has(key) || knownPhrases.has(key)) continue;

    const found = findPhraseMatchInRoots(roots, card.phrase);
    if (!found) continue;

    const id = `nudge-${markCounter++}`;
    cardsById.set(id, card);
    usedPhrases.add(key);

    const { node, idx, length } = found;
    const before = node.nodeValue.slice(0, idx);
    const match = node.nodeValue.slice(idx, idx + length);
    const after = node.nodeValue.slice(idx + length);

    const mark = document.createElement("mark");
    mark.setAttribute(MARK_ATTR, "true");
    mark.setAttribute("data-nudge-id", id);
    mark.setAttribute("tabindex", "0");
    mark.textContent = match;
    mark.addEventListener("mouseenter", () => openCardForMark(mark));
    mark.addEventListener("click", (e) => {
      e.stopPropagation();
      openCardForMark(mark);
    });
    mark.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openCardForMark(mark);
      }
    });
    mark.addEventListener("mouseleave", scheduleHideCard);

    const frag = document.createDocumentFragment();
    if (before) frag.appendChild(document.createTextNode(before));
    frag.appendChild(mark);
    if (after) frag.appendChild(document.createTextNode(after));

    node.parentNode.replaceChild(frag, node);
    count++;
  }

  return count;
}

async function scanPage(force = false) {
  if (isScanning) {
    pendingRescan = true;
    pendingRescanForce = pendingRescanForce || force;
    return;
  }
  [currentSettings, pausedUntil] = await Promise.all([getSettings(), getPausedUntil()]);
  knownPhrases = new Set(await getKnownWords(currentSettings.language));

  if (!currentSettings.consentGranted) {
    console.log("[Nudge] Skipped: page reading consent not granted yet. Open Nudge Settings or Popup to accept.");
    clearHighlights();
    if (selectionBtn) selectionBtn.hidden = true;
    return;
  }

  if (pausedUntil > Date.now()) {
    console.log("[Nudge] Skipped: globally paused until", new Date(pausedUntil).toLocaleTimeString());
    clearHighlights();
    if (selectionBtn) selectionBtn.hidden = true;
    return;
  }

  if (isPrivatePage()) {
    console.log("[Nudge] Skipped: private or sensitive page.");
    clearHighlights();
    return;
  }

  if (currentDomain && currentSettings.blockedSites.includes(currentDomain)) {
    console.log("[Nudge] Skipped: site is blocked.", { domain: currentDomain });
    clearHighlights();
    return;
  }

  const tScan0 = performance.now();
  applyShadowTheme(currentSettings.language);
  const perPage = Number(currentSettings.highlightsPerPage) || 6;
  const targetChars = Math.min(1400, Math.max(900, perPage * 150));
  const text = extractVisibleText(targetChars);
  const domMs = Math.round(performance.now() - tScan0);
  if (!text) {
    console.log("[Nudge] Skipped: extracted 0 chars from main content.");
    return;
  }

  const english = isEnglishText(text);
  if (!english) {
    console.log("[Nudge] Skipped: page text is not English.", {
      isEnglish: false,
      language: currentSettings.language,
      textLength: text.length,
    });
    clearHighlights();
    return;
  }

  const dailyUsed = await getDailyHighlightCount();
  const maxPerDay = Number(currentSettings.maxPerDay) || 200;
  const remainingToday = Math.max(0, maxPerDay - dailyUsed);
  if (remainingToday <= 0) {
    console.log("[Nudge] Skipped: daily comfort limit reached.", {
      isEnglish: true,
      dailyUsed,
      maxPerDay,
    });
    return;
  }

  const signature = `${currentSettings.language}:${currentSettings.level}:${currentSettings.focus}:${perPage}:${text.slice(0, 200)}`;
  if (!force && signature === lastScannedSignature) return;

  isScanning = true;
  try {
    const cap = Math.min(6, perPage, remainingToday);
    const chunks = splitTextIntoChunks(text, 1400, 1);

    console.log("[Nudge] Scanning English main-body text", {
      isEnglish: true,
      textLength: text.length,
      chunks: chunks.length,
      targetHighlights: cap,
      language: currentSettings.language,
      level: currentSettings.level,
    });

    clearHighlights();
    lastScannedSignature = signature;

    const usedPhrases = new Set();
    let totalInserted = 0;
    let totalCards = 0;
    let lastError = null;

    let aiMs = 0;
    let markMs = 0;
    for (const chunk of chunks) {
      const remainingForPage = cap - totalInserted;
      if (remainingForPage <= 0) break;

      const batchCount = Math.min(6, Math.max(2, remainingForPage));
      const tAi0 = performance.now();
      const response = await sendRuntimeMessage({
        type: "GET_CARDS",
        text: chunk,
        settings: {
          ...currentSettings,
          batchCount,
          knownWords: Array.from(knownPhrases),
        },
      });
      aiMs += Math.round(performance.now() - tAi0);

      const cardCount = Array.isArray(response?.cards) ? response.cards.length : 0;
      totalCards += cardCount;
      if (response?.error) lastError = response.error;

      if (response?.ok && cardCount > 0) {
        const tMark0 = performance.now();
        totalInserted += highlightCards(response.cards, remainingForPage, usedPhrases);
        markMs += Math.round(performance.now() - tMark0);
      }
    }

    if (totalInserted > 0 && !countedThisPage) {
      countedThisPage = true;
      await incrementDailyHighlightCount(totalInserted);
    }

    const totalMs = Math.round(performance.now() - tScan0);
    console.log(
      `[Nudge perf] domMs=${domMs} aiRoute=cloud-first aiMs=${aiMs} markMs=${markMs} totalMs=${totalMs}`
    );

    console.log("[Nudge] Scan complete", {
      isEnglish: true,
      textLength: text.length,
      cardCount: totalCards,
      insertedCount: totalInserted,
      error: lastError,
    });
  } catch (err) {
    console.log("[Nudge] Scan error", err?.message || err);
  } finally {
    isScanning = false;
    if (pendingRescan) {
      const nextForce = pendingRescanForce;
      pendingRescan = false;
      pendingRescanForce = false;
      scheduleRescan(nextForce);
    }
  }
}

function scheduleRescan(force = false) {
  clearTimeout(scanTimer);
  scanTimer = setTimeout(() => scanPage(force), 150);
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.nudge_paused_until) {
    pausedUntil = Number(changes.nudge_paused_until.newValue) || 0;
    if (pausedUntil > Date.now()) {
      clearHighlights();
      if (selectionBtn) selectionBtn.hidden = true;
    } else {
      scheduleRescan(true);
    }
    return;
  }
  if (areaName === "local" && changes.nudge_saved_cards) {
    const list = Array.isArray(changes.nudge_saved_cards.newValue)
      ? changes.nudge_saved_cards.newValue
      : [];
    savedIds = new Set(list.map((item) => item.id));
    return;
  }
  if (areaName === "local" && changes.nudge_known_words) {
    const lang = currentSettings?.language || "ja";
    const map = changes.nudge_known_words.newValue || {};
    knownPhrases = new Set(Array.isArray(map[lang]) ? map[lang] : []);
    return;
  }
  if (areaName !== "sync") return;

  const prevBlocked = currentSettings?.blockedSites || [];
  getSettings().then((nextSettings) => {
    currentSettings = nextSettings;
    const nowBlocked = currentDomain && nextSettings.blockedSites.includes(currentDomain);
    const wasBlocked = currentDomain && prevBlocked.includes(currentDomain);

    if (nowBlocked && !wasBlocked) {
      clearHighlights();
      showUndoToast(currentDomain);
      return;
    }

    if (!nowBlocked && wasBlocked) {
      scheduleRescan(true);
      return;
    }

    if (changes.consentGranted) {
      if (!nextSettings.consentGranted) {
        clearHighlights();
        if (selectionBtn) selectionBtn.hidden = true;
        return;
      }
      scheduleRescan(true);
      return;
    }

    if (changes.language || changes.level || changes.focus || changes.highlightsPerPage) {
      applyShadowTheme(nextSettings.language);
      scheduleRescan(true);
    }
  });
});

window.addEventListener("yt-navigate-finish", () => {
  lastScannedSignature = "";
  scheduleRescan(true);
});

const titleEl = document.querySelector("title");
if (titleEl) {
  const observer = new MutationObserver(() => {
    if (window.location.hostname.includes("youtube.com")) {
      scheduleRescan(false);
    }
  });
  observer.observe(titleEl, { childList: true });
}

// Watch for Google Translate rewriting the page into English after document_idle
const translateObserver = new MutationObserver((mutations) => {
  for (const m of mutations) {
    const target = m.target;
    if (
      target instanceof Element &&
      (target.id === HOST_ID || target.closest(`#${HOST_ID}`) || target.hasAttribute(MARK_ATTR))
    ) {
      return;
    }
  }
  if (document.documentElement.classList.contains("translated-ltr")) {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => scanPage(false), 700);
  }
});

translateObserver.observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["class", "lang"],
  childList: true,
  subtree: true,
});

document.addEventListener("click", (event) => {
  if (!cardEl || !cardEl.classList.contains("open")) return;
  if (activeMarkEl && event.target === activeMarkEl) return;
  if (event.composedPath().includes(cardEl)) return;
  cardEl.classList.remove("open");
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && cardEl && cardEl.classList.contains("open")) {
    cardEl.classList.remove("open");
    activeMarkEl = null;
  }
});

async function init() {
  const [settings, saved, pauseTs] = await Promise.all([
    getSettings(),
    getSavedCards(),
    getPausedUntil(),
  ]);
  currentSettings = settings;
  pausedUntil = pauseTs;
  knownPhrases = new Set(await getKnownWords(settings.language));
  savedIds = new Set(saved.map((item) => item.id));

  if (!currentSettings.consentGranted) {
    console.log("[Nudge] Skipped: page reading consent not granted yet. Open Nudge Settings or Popup to accept.");
    clearHighlights();
    return;
  }
  if (pausedUntil > Date.now()) {
    console.log("[Nudge] Skipped: globally paused until", new Date(pausedUntil).toLocaleTimeString());
    clearHighlights();
    return;
  }

  if (isPrivatePage()) {
    console.log("[Nudge] Skipped: private or sensitive page.");
    clearHighlights();
    return;
  }

  if (currentDomain && currentSettings.blockedSites.includes(currentDomain)) {
    return;
  }
  await scanPage(false);
}

init();
