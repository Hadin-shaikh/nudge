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
} from "../shared/storage.js";

if (!window.__nudgeContentLoaded) {
  window.__nudgeContentLoaded = true;
}

const HOST_ID = "nudge-shadow-host";
const MARK_ATTR = "data-nudge-mark";
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "CODE", "PRE", "MARK"]);

const currentDomain = normalizeDomain(window.location.hostname);

let currentSettings = null;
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
      --accent: #2d5a7b;
      --tint: #eef4f8;
      --secondary: #4f7c9c;
      --pattern: none;
      --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
      font-family: "Segoe UI Variable", "Segoe UI", ui-sans-serif, -apple-system, sans-serif;
    }

    .nudge-card {
      position: fixed;
      z-index: 2147483647;
      width: 344px;
      max-width: calc(100vw - 24px);
      background: #ffffff;
      color: #1b1f23;
      border-radius: 14px;
      padding: 15px 16px 14px;
      box-shadow:
        0 0 0 1px rgba(15, 23, 42, 0.08),
        0 10px 28px -6px rgba(15, 23, 42, 0.16),
        0 2px 6px 0 rgba(15, 23, 42, 0.06);
      opacity: 0;
      transform: translateY(6px) scale(0.97);
      will-change: opacity, transform;
      pointer-events: none;
      transition: opacity 160ms var(--ease-out), transform 160ms var(--ease-out);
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
      background: #f6f7f8;
      font-size: 0.79rem;
      line-height: 1.45;
      color: #3a4149;
    }

    .nudge-example {
      margin: 0 0 12px;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--tint);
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

  shadowRoot.append(style, cardEl, toastEl);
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
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (cardEl) cardEl.classList.remove("open");
    activeMarkEl = null;
  }, 180);
}

function positionCardNear(targetEl) {
  const rect = targetEl.getBoundingClientRect();
  const cardWidth = 332;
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
  const whyLabel = document.createElement("span");
  whyLabel.className = "nudge-section-label";
  whyLabel.textContent = "Why";
  why.append(whyLabel, document.createTextNode(card.why));

  const rule = document.createElement("p");
  rule.className = "nudge-rule";
  const ruleLabel = document.createElement("span");
  ruleLabel.className = "nudge-section-label";
  ruleLabel.textContent = "Rule";
  rule.append(ruleLabel, document.createTextNode(card.rule));

  const example = document.createElement("p");
  example.className = "nudge-example";
  example.textContent = card.example;

  if (card.exampleTranslation) {
    const exampleTr = document.createElement("span");
    exampleTr.className = "nudge-example-tr";
    exampleTr.textContent = card.exampleTranslation;
    example.appendChild(exampleTr);
  }

  const explainBox = document.createElement("p");
  explainBox.className = "nudge-explain-box";
  explainBox.hidden = true;

  const actions = document.createElement("div");
  actions.className = "nudge-actions";

  const btnGroup = document.createElement("div");
  btnGroup.className = "nudge-btn-group";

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

  saveBtn.addEventListener("click", async () => {
    const isSaved = savedIds.has(cardStorageId);
    if (isSaved) {
      await removeSavedCard(cardStorageId);
      savedIds.delete(cardStorageId);
      updateSaveBtn(false);
    } else {
      await saveCard(card, currentSettings?.language || "");
      savedIds.add(cardStorageId);
      updateSaveBtn(true);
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
      const response = await chrome.runtime.sendMessage({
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
    } catch {
      explainBox.textContent = "Could not reach Nudge background worker.";
      explainBox.hidden = false;
      explainBtn.disabled = false;
      explainBtn.textContent = "Explain more";
    }
  });

  btnGroup.append(saveBtn, explainBtn);

  const blockLink = document.createElement("button");
  blockLink.type = "button";
  blockLink.className = "nudge-link";
  blockLink.textContent = "Not on this site";
  blockLink.addEventListener("click", async () => {
    await blockCurrentSite();
  });

  actions.append(btnGroup, blockLink);
  cardEl.append(head, translation, why, rule, example, explainBox, actions);

  positionCardNear(markEl);
  requestAnimationFrame(() => {
    cardEl.classList.add("open");
  });
}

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
      background-color: color-mix(in srgb, var(--nudge-accent, #2d5a7b) 18%, transparent);
      color: inherit;
      border-bottom: 2px solid var(--nudge-accent, #2d5a7b);
      border-radius: 4px;
      padding: 1px 4px;
      box-decoration-break: clone;
      -webkit-box-decoration-break: clone;
      cursor: pointer;
      transition: background-color 150ms cubic-bezier(0.23, 1, 0.32, 1);
    }
    mark[data-nudge-mark="true"]:hover {
      background-color: color-mix(in srgb, var(--nudge-accent, #2d5a7b) 28%, transparent);
    }
    mark[data-nudge-mark="true"]:focus-visible {
      outline: 2px solid var(--nudge-accent, #2d5a7b);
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
  "nav, header, footer, aside, [role='navigation'], [role='banner'], [role='contentinfo'], #mw-navigation, #mw-panel, #nudge-shadow-host";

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
    if (!key || usedPhrases.has(key)) continue;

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
  currentSettings = await getSettings();

  if (currentDomain && currentSettings.blockedSites.includes(currentDomain)) {
    console.log("[Nudge] Skipped: site is blocked.", { domain: currentDomain });
    clearHighlights();
    return;
  }

  applyShadowTheme(currentSettings.language);
  const perPage = Number(currentSettings.highlightsPerPage) || 10;
  const targetChars = Math.min(10000, Math.max(1200, perPage * 90));
  const text = extractVisibleText(targetChars);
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
    const cap = Math.min(perPage, remainingToday);
    const maxChunks = Math.min(20, Math.max(1, Math.ceil(cap / 6)));
    const chunks = splitTextIntoChunks(text, 600, maxChunks);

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

    for (const chunk of chunks) {
      const remainingForPage = cap - totalInserted;
      if (remainingForPage <= 0) break;

      const batchCount = Math.min(10, Math.max(2, remainingForPage));
      const response = await chrome.runtime.sendMessage({
        type: "GET_CARDS",
        text: chunk,
        settings: { ...currentSettings, batchCount },
      });

      const cardCount = Array.isArray(response?.cards) ? response.cards.length : 0;
      totalCards += cardCount;
      if (response?.error) lastError = response.error;

      if (response?.ok && cardCount > 0) {
        totalInserted += highlightCards(response.cards, remainingForPage, usedPhrases);
      }
    }

    if (totalInserted > 0 && !countedThisPage) {
      countedThisPage = true;
      await incrementDailyHighlightCount(totalInserted);
    }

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
  scanTimer = setTimeout(() => scanPage(force), 350);
}

chrome.storage.onChanged.addListener((changes, areaName) => {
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
  const [settings, saved] = await Promise.all([getSettings(), getSavedCards()]);
  currentSettings = settings;
  savedIds = new Set(saved.map((item) => item.id));

  if (currentDomain && currentSettings.blockedSites.includes(currentDomain)) {
    return;
  }
  await scanPage(false);
}

init();
