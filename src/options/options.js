import { LANGUAGES, THEMES, applyTheme } from "../shared/themes.js";
import { canSpeakLanguage, speakText } from "../shared/speech.js";
import {
  LEVEL_LIMITS,
  getSettings,
  saveSettings,
  normalizeDomain,
  getSavedCards,
  saveCard,
  removeSavedCard,
  makeCardId,
} from "../shared/storage.js";

const languageGrid = document.getElementById("language-grid");
const levelGroup = document.getElementById("level-group");
const focusGroup = document.getElementById("focus-group");
const blockedForm = document.getElementById("blocked-form");
const blockedInput = document.getElementById("blocked-input");
const blockedError = document.getElementById("blocked-error");
const blockedList = document.getElementById("blocked-list");
const blockedEmpty = document.getElementById("blocked-empty");
const savedList = document.getElementById("saved-list");
const savedEmpty = document.getElementById("saved-empty");
const highlightsInput = document.getElementById("highlights-per-page");
const highlightsRangeHint = document.getElementById("highlights-range-hint");
const maxPerDayInput = document.getElementById("max-per-day");
const saveSettingsBtn = document.getElementById("save-settings-btn");
const previewCardEl = document.getElementById("preview-card");
const saveStatus = document.getElementById("save-status");

const PREVIEW_SAMPLES = {
  de: {
    phrase: "school",
    translation: "Schule",
    why: "Everyday noun used in school and education topics.",
    rule: "Feminine noun (die Schule, plural: die Schulen). Capitalized because all German nouns are capitalized.",
    example: "Ich gehe gern in die Schule.",
    exampleTranslation: "I like going to school.",
  },
  ja: {
    phrase: "morning routine",
    translation: "朝のルーティン",
    why: "Common phrase in daily vlogs and schedules.",
    rule: "Use の (no) to connect two nouns: 朝 + の + ルーティン.",
    example: "私の朝のルーティンです。",
    exampleTranslation: "This is my morning routine.",
  },
  es: {
    phrase: "little by little",
    translation: "poco a poco",
    why: "Natural everyday idiom for gradual progress.",
    rule: "Fixed adverbial phrase; never changes for gender or number.",
    example: "Aprendo español poco a poco.",
    exampleTranslation: "I am learning Spanish little by little.",
  },
};

let statusTimer = null;
let currentSettings = null;

function flashSaved(label = "Saved") {
  saveStatus.textContent = label;
  saveStatus.classList.add("visible");
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    saveStatus.classList.remove("visible");
  }, 1400);
}

function renderLanguages(selectedId) {
  languageGrid.innerHTML = "";
  for (const lang of LANGUAGES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lang-btn";
    btn.role = "radio";
    btn.dataset.value = lang.id;
    btn.setAttribute("aria-checked", String(lang.id === selectedId));

    const nativeSpan = document.createElement("span");
    nativeSpan.className = "lang-native";
    nativeSpan.textContent = lang.nativeName;

    const engSpan = document.createElement("span");
    engSpan.className = "lang-english";
    engSpan.textContent = lang.name;

    btn.append(nativeSpan, engSpan);
    btn.addEventListener("click", async () => {
      if (currentSettings.language === lang.id) return;
      applyTheme(lang.id);
      currentSettings = await saveSettings({ language: lang.id });
      updateRadioSelection(languageGrid, lang.id);
      await renderPreviewCard();
      flashSaved(`Switched to ${lang.name}`);
    });

    languageGrid.appendChild(btn);
  }
}

function updateRadioSelection(container, value) {
  const buttons = container.querySelectorAll("[data-value]");
  for (const btn of buttons) {
    btn.setAttribute("aria-checked", String(btn.dataset.value === value));
  }
}

function getLevelLimits(level) {
  return LEVEL_LIMITS[level] || LEVEL_LIMITS.Beginner;
}

function syncHighlightsLimitUI(level, value) {
  const limits = getLevelLimits(level);
  highlightsInput.min = String(limits.min);
  highlightsInput.max = String(limits.max);
  if (highlightsRangeHint) {
    highlightsRangeHint.textContent = `(${limits.min}–${limits.max})`;
  }
  const parsed = Number(value);
  const base = Number.isFinite(parsed) ? Math.round(parsed) : limits.default;
  const clamped = Math.min(limits.max, Math.max(limits.min, base));
  highlightsInput.value = String(clamped);
  return clamped;
}

function wireSegmentedGroup(container, key) {
  const buttons = container.querySelectorAll(".seg-btn");
  for (const btn of buttons) {
    btn.role = "radio";
    btn.addEventListener("click", async () => {
      const value = btn.dataset.value;
      if (currentSettings[key] === value) return;
      const updates = { [key]: value };
      if (key === "level") {
        updates.highlightsPerPage = syncHighlightsLimitUI(value, highlightsInput.value);
      }
      currentSettings = await saveSettings(updates);
      updateRadioSelection(container, value);
      flashSaved();
    });
  }
}

function renderBlockedSites(sites) {
  blockedList.innerHTML = "";
  blockedEmpty.hidden = sites.length > 0;

  for (const domain of sites) {
    const li = document.createElement("li");
    li.className = "blocked-chip";

    const label = document.createElement("span");
    label.textContent = domain;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "remove-btn";
    removeBtn.setAttribute("aria-label", `Remove ${domain}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", async () => {
      const next = currentSettings.blockedSites.filter((d) => d !== domain);
      currentSettings = await saveSettings({ blockedSites: next });
      renderBlockedSites(currentSettings.blockedSites);
      flashSaved();
    });

    li.append(label, removeBtn);
    blockedList.appendChild(li);
  }
}

blockedForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  blockedError.hidden = true;

  const domain = normalizeDomain(blockedInput.value);
  if (!domain) {
    blockedError.textContent = "Enter a valid domain like example.com.";
    blockedError.hidden = false;
    return;
  }

  if (currentSettings.blockedSites.includes(domain)) {
    blockedError.textContent = `${domain} is already blocked.`;
    blockedError.hidden = false;
    return;
  }

  const next = [...currentSettings.blockedSites, domain];
  currentSettings = await saveSettings({ blockedSites: next });
  blockedInput.value = "";
  renderBlockedSites(currentSettings.blockedSites);
  flashSaved();
});

async function renderSavedCards() {
  const cards = await getSavedCards();
  savedList.innerHTML = "";
  savedEmpty.hidden = cards.length > 0;

  for (const item of cards) {
    const li = document.createElement("li");
    li.className = "saved-item";

    const top = document.createElement("div");
    top.className = "saved-top";

    const tr = document.createElement("span");
    tr.className = "saved-translation";
    tr.textContent = item.translation;

    const ph = document.createElement("span");
    ph.className = "saved-phrase";
    ph.textContent = item.phrase;

    top.append(tr, ph);

    const rule = document.createElement("p");
    rule.className = "saved-rule";
    rule.textContent = item.rule || item.why || "";

    const ex = document.createElement("p");
    ex.className = "saved-example";
    ex.textContent = item.exampleTranslation
      ? `${item.example} — ${item.exampleTranslation}`
      : item.example || "";

    const foot = document.createElement("div");
    foot.className = "saved-foot";

    const langBadge = document.createElement("span");
    langBadge.className = "saved-lang";
    langBadge.textContent = THEMES[item.language]?.name || item.language || "Saved";

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "saved-remove";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", async () => {
      await removeSavedCard(item.id);
      await renderSavedCards();
      flashSaved("Removed");
    });

    foot.append(langBadge, removeBtn);
    li.append(top, rule, ex, foot);
    savedList.appendChild(li);
  }
}

async function renderPreviewCard() {
  const langId = currentSettings.language || "ja";
  const theme = THEMES[langId] || THEMES.ja;
  const sample = PREVIEW_SAMPLES[langId] || {
    phrase: "school",
    translation: `${theme.name} sample`,
    why: "Everyday word used in reading and conversation.",
    rule: `Shown in ${theme.name} (${currentSettings.level}) mode.`,
    example: "Sample sentence in context.",
    exampleTranslation: "Simple English meaning.",
  };

  previewCardEl.innerHTML = "";

  const head = document.createElement("div");
  head.className = "preview-head";

  const ph = document.createElement("p");
  ph.className = "preview-phrase";
  ph.textContent = sample.phrase;

  const badge = document.createElement("span");
  badge.className = "preview-badge";
  badge.textContent = "On-Device";
  head.append(ph, badge);

  const tr = document.createElement("h3");
  tr.className = "preview-translation";
  tr.textContent = sample.translation;

  const why = document.createElement("p");
  why.className = "preview-why";
  why.textContent = sample.why;

  const rule = document.createElement("p");
  rule.className = "preview-rule";
  rule.textContent = sample.rule;

  const ex = document.createElement("p");
  ex.className = "preview-example";
  ex.textContent = sample.example;
  const exTr = document.createElement("span");
  exTr.textContent = sample.exampleTranslation;
  ex.appendChild(exTr);

  const explainBox = document.createElement("p");
  explainBox.className = "preview-rule";
  explainBox.hidden = true;

  const actions = document.createElement("div");
  actions.className = "preview-actions";

  if (canSpeakLanguage(langId)) {
    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "secondary-btn";
    speakBtn.textContent = "Speak";
    speakBtn.addEventListener("click", () => {
      speakText(`${sample.translation}. ${sample.example}`, langId);
    });
    actions.appendChild(speakBtn);
  }

  const savedCards = await getSavedCards();
  const cardId = makeCardId(sample, langId);
  let isSaved = savedCards.some((c) => c.id === cardId);

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "secondary-btn";
  const syncSaveBtn = () => {
    saveBtn.textContent = isSaved ? "Saved" : "Save";
    saveBtn.classList.toggle("saved", isSaved);
  };
  syncSaveBtn();
  saveBtn.addEventListener("click", async () => {
    if (isSaved) {
      await removeSavedCard(cardId);
      isSaved = false;
    } else {
      await saveCard({ ...sample, source: "On-Device" }, langId);
      isSaved = true;
    }
    syncSaveBtn();
    await renderSavedCards();
  });

  const explainBtn = document.createElement("button");
  explainBtn.type = "button";
  explainBtn.className = "primary-btn";
  explainBtn.textContent = "Explain more";
  explainBtn.addEventListener("click", async () => {
    if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      explainBtn.disabled = true;
      explainBtn.textContent = "Explaining…";
      try {
        const res = await chrome.runtime.sendMessage({
          type: "EXPLAIN_CARD",
          card: sample,
          settings: currentSettings,
        });
        explainBox.textContent = res?.ok
          ? res.text
          : res?.error || "Could not load explanation.";
        badge.textContent = res?.source || "Cloud";
      } catch {
        explainBox.textContent = "Could not reach Nudge background worker.";
      } finally {
        explainBox.hidden = false;
        explainBtn.disabled = false;
        explainBtn.textContent = "Explain more";
      }
    } else {
      explainBox.textContent =
        "Cloud Gemini explanation appears here when running inside the Chrome extension.";
      explainBox.hidden = false;
    }
  });

  actions.append(saveBtn, explainBtn);
  previewCardEl.append(head, tr, why, rule, ex, explainBox, actions);
}

saveSettingsBtn.addEventListener("click", async () => {
  const limits = getLevelLimits(currentSettings.level);
  const rawPerPage = Number(highlightsInput.value);
  const highlightsPerPage = Math.min(
    limits.max,
    Math.max(limits.min, Number.isFinite(rawPerPage) ? Math.round(rawPerPage) : limits.default)
  );
  const rawMaxDay = Number(maxPerDayInput.value);
  const maxPerDay = Math.min(
    1000,
    Math.max(1, Number.isFinite(rawMaxDay) ? Math.round(rawMaxDay) : 200)
  );
  highlightsInput.value = String(highlightsPerPage);
  maxPerDayInput.value = String(maxPerDay);
  currentSettings = await saveSettings({ highlightsPerPage, maxPerDay });
  flashSaved("Saved");
});

async function init() {
  currentSettings = await getSettings();
  applyTheme(currentSettings.language);
  renderLanguages(currentSettings.language);

  wireSegmentedGroup(levelGroup, "level");
  updateRadioSelection(levelGroup, currentSettings.level);

  wireSegmentedGroup(focusGroup, "focus");
  updateRadioSelection(focusGroup, currentSettings.focus);

  syncHighlightsLimitUI(currentSettings.level, currentSettings.highlightsPerPage);
  maxPerDayInput.value = String(currentSettings.maxPerDay ?? 200);

  renderBlockedSites(currentSettings.blockedSites);
  await renderPreviewCard();
  await renderSavedCards();
}

init();
