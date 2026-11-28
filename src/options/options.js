import "@fontsource/shippori-mincho/latin-400.css";
import "@fontsource/shippori-mincho/latin-700.css";
import "./options.css";

import { LANGUAGES, THEMES, LANGUAGE_PHOTOS, applyTheme } from "../shared/themes.js";
import { canSpeakLanguage, speakText } from "../shared/speech.js";
import { exportSavedCardsCsv, exportSavedCardsTsv } from "../shared/exportCards.js";
import {
  DEFAULT_SETTINGS,
  LEVEL_LIMITS,
  getSettings,
  saveSettings,
  normalizeDomain,
  getSavedCards,
  saveCard,
  removeSavedCard,
  makeCardId,
  getDailyHighlightCount,
  clearAllUserData,
} from "../shared/storage.js";
import {
  onUserAuthChanged,
  signUpEmail,
  signInEmail,
  signInWithGoogleIdToken,
  signOutUser,
  sendPasswordReset,
  deleteUserCloudData,
  deleteCurrentUser,
  saveUserCloudData,
  loadUserCloudData,
} from "../ai/firebase.js";

const ONBOARDED_KEY = "nudge.onboarded";

// Screens
const introScreen = document.getElementById("intro-screen");
const wizardScreen = document.getElementById("wizard-screen");
const dashboardShell = document.getElementById("dashboard-shell");

// Intro & Wizard controls
const getStartedBtn = document.getElementById("get-started-btn");
const watchDemoBtn = document.getElementById("watch-demo-btn");
const navLoginBtn = document.getElementById("nav-login-btn");
const navSignupBtn = document.getElementById("nav-signup-btn");
const navUserPill = document.getElementById("nav-user-pill");
const navUserAvatar = document.getElementById("nav-user-avatar");
const navUserEmail = document.getElementById("nav-user-email");
const navWorkspaceBtn = document.getElementById("nav-workspace-btn");
const landingAuthGuest = document.getElementById("landing-auth-guest");
const landingAuthUser = document.getElementById("landing-auth-user");
const aboutStartBtn = document.getElementById("about-start-btn");
const demoOpenBtn = document.getElementById("demo-open-btn");
const demoSpeakBtn = document.getElementById("demo-speak-btn");
const landingDemoCard = document.getElementById("landing-demo-card");
const demoPhraseEl = document.getElementById("demo-phrase");
const demoTranslationEl = document.getElementById("demo-translation");
const demoNoteEl = document.getElementById("demo-note");
const demoExampleTargetEl = document.getElementById("demo-example-target");
const demoExampleEnEl = document.getElementById("demo-example-en");
const viewAllLangsBtn = document.getElementById("view-all-langs-btn");
const wizardSkipBtn = document.getElementById("wizard-skip");
const wizardBackBtn = document.getElementById("wizard-back");
const wizardNextBtn = document.getElementById("wizard-next");
const wizardSaveBtn = document.getElementById("wizard-save");
const wizardKicker = document.getElementById("wizard-kicker");
const wizardTitle = document.getElementById("wizard-title");
const wizardSubtitle = document.getElementById("wizard-subtitle");
const wizardLangGrid = document.getElementById("wizard-language-grid");
const wizardLevelGroup = document.getElementById("wizard-level-group");
const wizardFocusGroup = document.getElementById("wizard-focus-group");
const wizardHighlights = document.getElementById("wizard-highlights");
const wizardRangeHint = document.getElementById("wizard-range-hint");
const wizardMaxDay = document.getElementById("wizard-max-day");
const summaryLang = document.getElementById("summary-lang");
const summaryLevel = document.getElementById("summary-level");
const summaryFocus = document.getElementById("summary-focus");

// Dashboard controls
const rerunIntroBtn = document.getElementById("rerun-intro-btn");
const dashTabHeading = document.getElementById("dash-tab-heading");
const dashActivePill = document.getElementById("dash-active-pill");
const dashJaBar = document.getElementById("dash-ja-bar");
const dashSummarySentence = document.getElementById("dash-summary-sentence");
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

// Practice test controls
const testNewPromptBtn = document.getElementById("test-new-prompt-btn");
const testSavedChip = document.getElementById("test-saved-chip");
const testSavedWordBadge = document.getElementById("test-saved-word-badge");
const testHintToggle = document.getElementById("test-hint-toggle");
const testTranslatePromptToggle = document.getElementById("test-translate-prompt-toggle");
const testPromptBox = document.getElementById("test-prompt-box");
const testPromptText = document.getElementById("test-prompt-text");
const testPromptHint = document.getElementById("test-prompt-hint");
const testPromptTranslation = document.getElementById("test-prompt-translation");
const testAnswerInput = document.getElementById("test-answer-input");
const testCheckBtn = document.getElementById("test-check-btn");
const testClearBtn = document.getElementById("test-clear-btn");
const testError = document.getElementById("test-error");
const testResult = document.getElementById("test-result");
const testAccuracy = document.getElementById("test-accuracy");
const testCorrectedLabel = document.getElementById("test-corrected-label");
const testCorrected = document.getElementById("test-corrected");
const testSpeakBtn = document.getElementById("test-speak-btn");
const testMistakesWrap = document.getElementById("test-mistakes-wrap");
const testMistakesList = document.getElementById("test-mistakes-list");
const testGuideList = document.getElementById("test-guide-list");

// Account controls
const accountSignedOut = document.getElementById("account-signed-out");
const accountSignedIn = document.getElementById("account-signed-in");
const accountUserSummary = document.getElementById("account-user-summary");
const googleSigninBtn = document.getElementById("google-signin-btn");
const emailAuthForm = document.getElementById("email-auth-form");
const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const emailSignupBtn = document.getElementById("email-signup-btn");
const syncNowBtn = document.getElementById("sync-now-btn");
const signoutBtn = document.getElementById("signout-btn");
const authStatus = document.getElementById("auth-status");
const authError = document.getElementById("auth-error");

let currentUser = null;
let activeTestPrompt = "";
let activeTestMode = "translate";
let useSavedWordForTest = false;
let recentTestPrompts = [];
let lastCorrectedText = "";

const PREVIEW_SAMPLES = {
  ja: {
    phrase: "competition",
    translation: "競争 (きょうそう)",
    why: "Everyday noun for a contest or rivalry.",
    rule: 'Pair with する (競争する) to mean "to compete".',
    example: "彼は競争に勝ちました。",
    exampleTranslation: "He won the competition.",
  },
  de: {
    phrase: "school",
    translation: "Schule",
    why: "Everyday noun used in school and education topics.",
    rule: "Feminine noun (die Schule, plural: die Schulen). Capitalized because all German nouns are capitalized.",
    example: "Ich gehe gern in die Schule.",
    exampleTranslation: "I like going to school.",
  },
  es: {
    phrase: "little by little",
    translation: "poco a poco",
    why: "Natural everyday idiom for gradual progress.",
    rule: "Fixed adverbial phrase; never changes for gender or number.",
    example: "Aprendo español poco a poco.",
    exampleTranslation: "I am learning Spanish little by little.",
  },
  fr: {
    phrase: "morning",
    translation: "matin",
    why: "Common noun for the early part of the day.",
    rule: "Masculine noun (le matin); use du matin for 'in the morning'.",
    example: "Je lis un livre le matin.",
    exampleTranslation: "I read a book in the morning.",
  },
  it: {
    phrase: "journey",
    translation: "viaggio",
    why: "Warm everyday noun for a trip or travel.",
    rule: "Masculine noun (il viaggio, plural: i viaggi). Use 'buon viaggio' to wish someone a good trip.",
    example: "Questo viaggio è stato meraviglioso.",
    exampleTranslation: "This journey was wonderful.",
  },
  ko: {
    phrase: "window",
    translation: "창문 (changmun)",
    why: "Concrete everyday noun found in stories and daily life.",
    rule: "Combine with 열다 (창문을 열다) to mean 'open the window'.",
    example: "아침에 창문을 열었어요.",
    exampleTranslation: "I opened the window in the morning.",
  },
  zh: {
    phrase: "tea",
    translation: "茶 (chá)",
    why: "Classic everyday noun in Chinese reading and culture.",
    rule: "Use 喝茶 (hē chá) for 'drink tea'; measure word is 杯 (bēi).",
    example: "我在安静的店里喝茶。",
    exampleTranslation: "I drink tea in a quiet shop.",
  },
  pt: {
    phrase: "lighthouse",
    translation: "farol",
    why: "Coastal noun common in Portuguese stories and travel.",
    rule: "Masculine noun (o farol, plural: os faróis).",
    example: "A luz do farol brilha sobre o mar.",
    exampleTranslation: "The lighthouse light shines over the sea.",
  },
  ar: {
    phrase: "light",
    translation: "نور (nūr)",
    why: "Frequent noun in Arabic literature and everyday speech.",
    rule: "Masculine noun; plural is أنوار (anwār).",
    example: "نور الصباح يملأ الغرفة.",
    exampleTranslation: "Morning light fills the room.",
  },
  hi: {
    phrase: "evening",
    translation: "शाम (shām)",
    why: "Everyday noun used when talking about time of day.",
    rule: "Feminine noun; use शाम को (shām ko) to mean 'in the evening'.",
    example: "शाम को हवा ठंडी हो जाती है।",
    exampleTranslation: "In the evening, the breeze turns cool.",
  },
  ru: {
    phrase: "snow",
    translation: "снег (sneg)",
    why: "Common noun in Russian stories and seasonal descriptions.",
    rule: "Masculine noun; 'идёт снег' literally means 'snow is walking/falling'.",
    example: "На улице тихо падает снег.",
    exampleTranslation: "Snow is falling quietly outside.",
  },
  nl: {
    phrase: "bridge",
    translation: "brug",
    why: "Everyday noun seen across Dutch cities and canals.",
    rule: "Common gender noun (de brug, plural: bruggen).",
    example: "We wandelen over de oude brug.",
    exampleTranslation: "We walk across the old bridge.",
  },
  el: {
    phrase: "sea",
    translation: "θάλασσα (thálassa)",
    why: "Essential noun in Greek reading and coastal life.",
    rule: "Feminine noun (η θάλασσα); stress falls on the first syllable.",
    example: "Η θάλασσα είναι γαλάζια σήμερα.",
    exampleTranslation: "The sea is bright blue today.",
  },
  tr: {
    phrase: "competition",
    translation: "yarışma",
    why: "Everyday noun for a contest, match, or friendly rivalry.",
    rule: "Derived from yarış (race) + -ma; use 'yarışmaya katılmak' for 'to join a competition'.",
    example: "Takımımız yarışmayı kazandı.",
    exampleTranslation: "Our team won the competition.",
  },
  sa: {
    phrase: "wisdom",
    translation: "प्रज्ञा (prajñā)",
    why: "Classical noun meaning insight, discernment, or wisdom.",
    rule: "Feminine noun ending in -ā; declined like रमा (ramā).",
    example: "प्रज्ञा जीवनस्य दीपः अस्ति।",
    exampleTranslation: "Wisdom is the lamp of life.",
  },
};

const WIZARD_META = [
  {
    kicker: "Step 01 of 03",
    title: "Pick the language you want to explore.",
    subtitle:
      "Choose from 14 languages. Each one sets up translations, grammar notes, and spoken audio where available.",
  },
  {
    kicker: "Step 02 of 03",
    title: "Choose your level and focus.",
    subtitle:
      "Tell Nudge how comfortable you feel today and which words or grammar patterns to surface first.",
  },
  {
    kicker: "Step 03 of 03",
    title: "Set a comfortable daily pace.",
    subtitle:
      "Decide how many highlights appear on a page and per day. You can change this anytime.",
  },
];

let statusTimer = null;
let currentSettings = null;
let wizardStep = 1;
let savedCardsCount = 0;

function getLevelLimits(level) {
  return LEVEL_LIMITS[level] || LEVEL_LIMITS.Beginner;
}

function clampHighlights(level, rawValue) {
  const limits = getLevelLimits(level);
  const parsed = Number(rawValue);
  const base = Number.isFinite(parsed) ? Math.round(parsed) : limits.default;
  return Math.min(limits.max, Math.max(limits.min, base));
}

function clampMaxPerDay(rawValue) {
  const parsed = Number(rawValue);
  return Math.min(1000, Math.max(1, Number.isFinite(parsed) ? Math.round(parsed) : 200));
}

function flashSaved(label = "Saved") {
  saveStatus.textContent = label;
  saveStatus.classList.add("visible");
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    saveStatus.classList.remove("visible");
  }, 1500);
}

function showScreen(screenName) {
  introScreen.hidden = screenName !== "intro";
  wizardScreen.hidden = screenName !== "wizard";
  dashboardShell.hidden = screenName !== "dashboard";
  const consentModal = document.getElementById("consent-modal");
  if (consentModal) {
    consentModal.hidden = !(screenName === "dashboard" && currentSettings?.consentStatus === "unset");
  }
}

function setWizardStep(step) {
  wizardStep = Math.max(1, Math.min(3, step));
  document.querySelectorAll(".wizard-panel").forEach((panel) => {
    const isCurrent = Number(panel.dataset.step) === wizardStep;
    if (isCurrent) {
      panel.hidden = false;
      requestAnimationFrame(() => panel.classList.add("is-active"));
    } else {
      panel.classList.remove("is-active");
      panel.hidden = true;
    }
  });

  document.querySelectorAll(".wizard-dot").forEach((dot) => {
    const n = Number(dot.dataset.dot);
    dot.classList.toggle("active", n === wizardStep);
    dot.classList.toggle("done", n < wizardStep);
  });

  const meta = WIZARD_META[wizardStep - 1];
  wizardKicker.textContent = meta.kicker;
  wizardTitle.textContent = meta.title;
  wizardSubtitle.textContent = meta.subtitle;
  wizardBackBtn.hidden = wizardStep === 1;
  wizardNextBtn.hidden = wizardStep === 3;
  wizardSaveBtn.hidden = wizardStep !== 3;

  if (wizardStep === 3) {
    const theme = THEMES[currentSettings.language] || THEMES.ja;
    summaryLang.textContent = `${theme.nativeName} · ${theme.name}`;
    summaryLevel.textContent = currentSettings.level;
    summaryFocus.textContent = currentSettings.focus;
    syncLimitsPair(
      wizardHighlights,
      wizardRangeHint,
      wizardMaxDay,
      currentSettings.level,
      currentSettings.highlightsPerPage,
      currentSettings.maxPerDay
    );
  }
}

function syncLimitsPair(hlInput, hintEl, maxInput, level, hlVal, maxVal) {
  const limits = getLevelLimits(level);
  hlInput.min = String(limits.min);
  hlInput.max = String(limits.max);
  if (hintEl) hintEl.textContent = `(${limits.min}–${limits.max})`;
  const clampedHl = clampHighlights(level, hlVal);
  const clampedMax = clampMaxPerDay(maxVal);
  hlInput.value = String(clampedHl);
  maxInput.value = String(clampedMax);
  return { highlightsPerPage: clampedHl, maxPerDay: clampedMax };
}

function updateRadioSelection(container, value) {
  for (const btn of container.querySelectorAll("[data-value]")) {
    btn.setAttribute("aria-checked", String(btn.dataset.value === value));
  }
}

function renderLanguageGrid(container, selectedId, onPick) {
  container.innerHTML = "";
  for (const lang of LANGUAGES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lang-btn";
    btn.role = "radio";
    btn.dataset.value = lang.id;
    btn.setAttribute("aria-checked", String(lang.id === selectedId));

    const engSpan = document.createElement("strong");
    engSpan.className = "lang-name";
    engSpan.textContent = lang.name;

    const nativeSpan = document.createElement("small");
    nativeSpan.className = "lang-native";
    nativeSpan.textContent = lang.nativeName;

    const textStack = document.createElement("span");
    textStack.className = "lang-text-stack";
    textStack.append(engSpan, nativeSpan);

    const photo = lang.id === "sa" ? "illustrations/sanskrit.jpg" : (LANGUAGE_PHOTOS[lang.id] || "").replace(/^places\//, "illustrations/");
    if (photo) {
      const thumb = document.createElement("span");
      thumb.className = "heritage-thumb";
      const bgImg = document.createElement("img");
      bgImg.src = `../assets/${photo}`;
      bgImg.alt = "";
      bgImg.setAttribute("aria-hidden", "true");
      thumb.appendChild(bgImg);
      btn.append(thumb, textStack);
    } else {
      btn.append(textStack);
    }
    btn.addEventListener("click", () => onPick(lang));
    container.appendChild(btn);
  }
}

function wireSegmented(container, key, onAfterPick) {
  for (const btn of container.querySelectorAll(".seg-btn")) {
    btn.role = "radio";
    btn.addEventListener("click", async () => {
      const value = btn.dataset.value;
      if (currentSettings[key] === value) return;
      const updates = { [key]: value };
      if (key === "level") {
        updates.highlightsPerPage = clampHighlights(value, currentSettings.highlightsPerPage);
      }
      currentSettings = await saveSettings(updates);
      onAfterPick(value);
    });
  }
}

const FUMI_FILTERS = {
  ja: "none",
  de: "hue-rotate(135deg) saturate(0.85)",
  es: "hue-rotate(-10deg) saturate(1.05)",
  sa: "hue-rotate(38deg) saturate(0.9)",
  ar: "hue-rotate(165deg) saturate(0.85)",
  fr: "hue-rotate(215deg) saturate(0.8)",
  ko: "hue-rotate(170deg) saturate(0.85)",
  zh: "hue-rotate(-4deg) saturate(1.1)",
  it: "hue-rotate(95deg) saturate(0.85)",
  pt: "hue-rotate(205deg) saturate(0.9)",
  hi: "hue-rotate(180deg) saturate(0.9)",
  ru: "hue-rotate(210deg) saturate(0.75)",
  tr: "hue-rotate(185deg) saturate(0.9)",
  nl: "hue-rotate(215deg) saturate(0.85)",
  el: "hue-rotate(205deg) saturate(0.9)",
};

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

const HERITAGE_META = {
  ja: { sub: "Kyoto, sakura and Mount Fuji", symbol: "🌸" },
  fr: { sub: "Parisian architecture", symbol: "⌁" },
  de: { sub: "Black Forest and Bauhaus", symbol: "🌲" },
  it: { sub: "Tuscany and the Mediterranean", symbol: "☀" },
  es: { sub: "Spanish architecture", symbol: "✿" },
  ko: { sub: "Hanok architecture", symbol: "⌂" },
  zh: { sub: "Traditional ink landscapes", symbol: "山" },
  pt: { sub: "Lisbon and Azulejo tiles", symbol: "▧" },
  ar: { sub: "Geometric art and desert landscapes", symbol: "◇" },
  hi: { sub: "Indian architecture and Jaipur", symbol: "✺" },
  ru: { sub: "Moscow and winter landscapes", symbol: "❄" },
  nl: { sub: "Tulips and Amsterdam canals", symbol: "🌷" },
  el: { sub: "Aegean architecture", symbol: "◡" },
  tr: { sub: "Ottoman architecture and Istanbul", symbol: "☾" },
  sa: { sub: "Classical manuscripts and temple architecture", symbol: "ॐ" },
};

function animateStatValue(el, nextVal) {
  if (!el) return;
  const target = Number(nextVal) || 0;
  const prev = Number(el.dataset.targetVal ?? el.textContent);
  el.dataset.targetVal = String(target);
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || prev === target) {
    el.textContent = String(target);
    return;
  }
  const start = performance.now();
  const dur = 420;
  const step = (now) => {
    const p = Math.min(1, (now - start) / dur);
    el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

let lastBannerLang = null;

function syncDashboardHeader() {
  applyTheme(currentSettings.language);
  const theme = THEMES[currentSettings.language] || THEMES.ja;
  dashActivePill.textContent = `${theme.name} · ${currentSettings.level}`;
  dashJaBar.hidden = currentSettings.language !== "ja";
  document.documentElement.style.setProperty(
    "--fumi-filter",
    FUMI_FILTERS[currentSettings.language] || "none"
  );
  const wordLabel = savedCardsCount === 1 ? "saved word" : "saved words";
  dashSummarySentence.textContent = `Showing up to ${currentSettings.highlightsPerPage} highlights per page and ${currentSettings.maxPerDay} per day, with ${savedCardsCount} ${wordLabel}.`;

  animateStatValue(document.getElementById("stat-highlights"), currentSettings.highlightsPerPage);
  animateStatValue(document.getElementById("stat-saved"), savedCardsCount);
  animateStatValue(document.getElementById("stat-daily"), currentSettings.maxPerDay);

  const eyebrowEl = document.getElementById("dash-lang-eyebrow");
  if (eyebrowEl) {
    eyebrowEl.textContent = `${theme.name} · ${theme.nativeName}`.toUpperCase();
  }
  const rhythmLangEl = document.getElementById("rhythm-lang");
  const rhythmLevelEl = document.getElementById("rhythm-level");
  const rhythmStatusEl = document.getElementById("rhythm-status");
  if (rhythmLangEl) rhythmLangEl.textContent = theme.name;
  if (rhythmLevelEl) rhythmLevelEl.textContent = currentSettings.level;
  if (rhythmStatusEl) rhythmStatusEl.textContent = `${dailyUsedCount} / ${currentSettings.maxPerDay} today`;

  const banner = document.getElementById("themeBanner");
  const labelEl = document.getElementById("themeLabel");
  const subEl = document.getElementById("themeSub");
  const symEl = document.getElementById("themeSymbol");
  const themeSlug = getThemeSlug(currentSettings.language || theme.name);
  if (banner) {
    banner.className = `theme-banner heritage-live theme-${themeSlug}`;
    banner.style.backgroundImage = `linear-gradient(90deg, rgba(255, 250, 246, 0.92) 0%, rgba(255, 250, 246, 0.72) 28%, rgba(255, 250, 246, 0) 58%), url("../assets/heritage/${themeSlug}.jpg")`;
    banner.style.backgroundSize = "cover";
    if (lastBannerLang && lastBannerLang !== currentSettings.language) {
      banner.classList.remove("is-sweeping");
      void banner.offsetWidth;
      banner.classList.add("is-sweeping");
    }
    lastBannerLang = currentSettings.language;
  }
  if (labelEl) labelEl.textContent = `${theme.name} · ${theme.nativeName}`;
  const meta = HERITAGE_META[currentSettings.language] || HERITAGE_META.ja;
  if (subEl) subEl.textContent = meta.sub;
  if (symEl) symEl.textContent = meta.symbol;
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
    removeBtn.textContent = "Remove";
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

async function renderSavedCards() {
  const cards = await getSavedCards();
  savedCardsCount = cards.length;
  syncDashboardHeader();
  savedList.innerHTML = "";
  savedEmpty.hidden = cards.length > 0;
  const exportCsvBtn = document.getElementById("export-csv-btn");
  const exportTsvBtn = document.getElementById("export-tsv-btn");
  if (exportCsvBtn) exportCsvBtn.disabled = cards.length === 0;
  if (exportTsvBtn) exportTsvBtn.disabled = cards.length === 0;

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
  const example = PREVIEW_SAMPLES[langId] || {
    phrase: "competition",
    translation: PREVIEW_SAMPLES.ja.translation,
    why: `Shown in ${theme.name} (${currentSettings.level}) mode when browsing English pages.`,
    rule: "Hover any highlighted word on an article to hear it or save it.",
    example: "They won the competition together.",
    exampleTranslation: "Example shown in context.",
  };

  previewCardEl.innerHTML = "";
  const head = document.createElement("div");
  head.className = "preview-head";
  const ph = document.createElement("p");
  ph.className = "preview-phrase";
  ph.textContent = example.phrase;
  head.append(ph);

  const tr = document.createElement("h3");
  tr.className = "preview-translation";
  tr.textContent = example.translation;

  const why = document.createElement("p");
  why.className = "preview-why";
  why.textContent = example.why;

  const rule = document.createElement("p");
  rule.className = "preview-rule";
  rule.textContent = example.rule;

  const ex = document.createElement("p");
  ex.className = "preview-example";
  ex.textContent = example.example;
  const exTr = document.createElement("span");
  exTr.className = "preview-example-en";
  exTr.textContent = example.exampleTranslation;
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
      speakText(`${example.translation}. ${example.example}`, langId);
    });
    actions.appendChild(speakBtn);
  }

  const savedCards = await getSavedCards();
  const cardId = makeCardId(example, langId);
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
      await saveCard({ ...example, source: "On-Device" }, langId);
      isSaved = true;
    }
    syncSaveBtn();
    await renderSavedCards();
  });

  const explainBtn = document.createElement("button");
  explainBtn.type = "button";
  explainBtn.className = "cta-btn compact";
  explainBtn.textContent = "Explain more";
  explainBtn.addEventListener("click", async () => {
    if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      explainBtn.disabled = true;
      explainBtn.textContent = "Explaining...";
      try {
        const res = await chrome.runtime.sendMessage({
          type: "EXPLAIN_CARD",
          card: example,
          settings: currentSettings,
        });
        explainBox.textContent = res?.ok ? res.text : res?.error || "Could not load explanation.";
      } catch {
        explainBox.textContent = "Could not reach Nudge background worker.";
      } finally {
        explainBox.hidden = false;
        explainBtn.disabled = false;
        explainBtn.textContent = "Explain more";
      }
    } else {
      explainBox.textContent = "Cloud Gemini explanation appears here when running inside Chrome.";
      explainBox.hidden = false;
    }
  });

  actions.append(saveBtn, explainBtn);
  previewCardEl.append(head, tr, why, rule, ex, explainBox, actions);
}

async function generateAndShowPrompt({ clearPrevious = true } = {}) {
  if (!testNewPromptBtn || !testPromptBox) return;
  testError.hidden = true;
  if (clearPrevious) {
    testAnswerInput.value = "";
    testResult.hidden = true;
  }

  let savedWord = "";
  if (useSavedWordForTest) {
    const saved = await getSavedCards();
    const matching = saved.filter(
      (c) => (c.language || currentSettings.language) === currentSettings.language
    );
    if (!matching.length) {
      useSavedWordForTest = false;
      if (testSavedChip) testSavedChip.setAttribute("aria-pressed", "false");
      if (testSavedWordBadge) testSavedWordBadge.hidden = true;
      testError.textContent =
        "No saved words yet for this language — save a word from any webpage or click 'Save fix' below first.";
      testError.hidden = false;
      return;
    }
    const pick = matching[Math.floor(Math.random() * matching.length)];
    savedWord = pick.translation || pick.phrase || "";
  }

  if (testSavedWordBadge) {
    if (savedWord) {
      testSavedWordBadge.textContent = `Practicing saved word: ${savedWord}`;
      testSavedWordBadge.hidden = false;
    } else {
      testSavedWordBadge.hidden = true;
    }
  }

  testNewPromptBtn.disabled = true;
  testNewPromptBtn.textContent = "Generating...";
  testPromptText.textContent = "Generating prompt…";
  testPromptHint.hidden = true;
  if (testHintToggle) testHintToggle.hidden = true;
  if (testPromptTranslation) testPromptTranslation.hidden = true;
  if (testTranslatePromptToggle) testTranslatePromptToggle.hidden = true;
  testPromptBox.hidden = false;

  try {
    const res = await chrome.runtime.sendMessage({
      type: "GENERATE_TEST_PROMPT",
      settings: currentSettings,
      options: {
        mode: activeTestMode,
        savedWord,
        previousPrompts: recentTestPrompts,
      },
    });
    if (!res?.ok) throw new Error(res?.error || "Could not generate prompt.");
    activeTestPrompt = res.prompt || "";
    if (activeTestPrompt) {
      recentTestPrompts = [...recentTestPrompts.slice(-5), activeTestPrompt];
    }
    testPromptText.textContent = activeTestPrompt;
    testPromptHint.textContent = res.hint ? `Hint: ${res.hint}` : "";
    testPromptHint.hidden = true;
    if (testHintToggle) {
      testHintToggle.hidden = !res.hint;
      testHintToggle.textContent = "Show hint";
    }
    if (testPromptTranslation && testTranslatePromptToggle) {
      const hasTr = activeTestMode === "reply" && Boolean(res.promptTranslation);
      testPromptTranslation.textContent = hasTr ? `English: ${res.promptTranslation}` : "";
      testPromptTranslation.hidden = true;
      testTranslatePromptToggle.hidden = !hasTr;
      testTranslatePromptToggle.textContent = "Translate prompt";
    }
  } catch (err) {
    testPromptBox.hidden = !activeTestPrompt;
    testError.textContent = err?.message || "Could not generate prompt.";
    testError.hidden = false;
  } finally {
    testNewPromptBtn.disabled = false;
    testNewPromptBtn.textContent = "New prompt";
  }
}

function activateTab(tabId) {
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabId);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    const active = p.id === `tab-${tabId}`;
    p.hidden = !active;
    p.classList.toggle("active", active);
  });
  const labels = {
    overview: "Learn a language as you read.",
    test: "Practice test",
    saved: "Saved words",
    sites: "Blocked sites",
    settings: "Preferences",
    account: "Account",
  };
  dashTabHeading.textContent = labels[tabId] || "Learn a language as you read.";
  const subtitleEl = document.getElementById("dash-subtitle");
  if (subtitleEl) {
    subtitleEl.hidden = tabId !== "overview";
  }
  if (tabId === "test" && !activeTestPrompt && typeof generateAndShowPrompt === "function") {
    generateAndShowPrompt({ clearPrevious: false });
  }
}

function syncAllUI() {
  renderLanguageGrid(wizardLangGrid, currentSettings.language, async (lang) => {
    currentSettings = await saveSettings({ language: lang.id });
    syncAllUI();
  });
  renderLanguageGrid(languageGrid, currentSettings.language, async (lang) => {
    currentSettings = await saveSettings({ language: lang.id });
    syncAllUI();
    await renderPreviewCard();
    flashSaved(`Switched to ${lang.name}`);
  });

  updateRadioSelection(wizardLevelGroup, currentSettings.level);
  updateRadioSelection(wizardFocusGroup, currentSettings.focus);
  updateRadioSelection(levelGroup, currentSettings.level);
  updateRadioSelection(focusGroup, currentSettings.focus);

  syncLimitsPair(
    highlightsInput,
    highlightsRangeHint,
    maxPerDayInput,
    currentSettings.level,
    currentSettings.highlightsPerPage,
    currentSettings.maxPerDay
  );
  syncDashboardHeader();
  syncConsentUI();
  const selectedLangEl = document.getElementById("wizard-selected-lang");
  if (selectedLangEl) {
    const activeTheme = THEMES[currentSettings.language] || THEMES.ja;
    selectedLangEl.textContent = activeTheme.name;
  }
}

function syncConsentUI() {
  const badge = document.getElementById("consent-status-badge");
  const toggleBtn = document.getElementById("consent-toggle-btn");
  const granted = Boolean(currentSettings?.consentGranted);
  if (badge) {
    badge.textContent = granted ? "Enabled" : "Disabled";
  }
  if (toggleBtn) {
    toggleBtn.textContent = granted ? "Disable page reading" : "Enable page reading";
  }
}

function bindEvents() {
  const consentModal = document.getElementById("consent-modal");
  const consentAcceptBtn = document.getElementById("consent-accept-btn");
  const consentDeclineBtn = document.getElementById("consent-decline-btn");
  const consentToggleBtn = document.getElementById("consent-toggle-btn");

  if (consentAcceptBtn) {
    consentAcceptBtn.addEventListener("click", async () => {
      currentSettings = await saveSettings({ consentGranted: true, consentStatus: "accepted" });
      if (consentModal) consentModal.hidden = true;
      syncConsentUI();
      flashSaved("Page reading enabled");
    });
  }
  if (consentDeclineBtn) {
    consentDeclineBtn.addEventListener("click", async () => {
      currentSettings = await saveSettings({ consentGranted: false, consentStatus: "declined" });
      if (consentModal) consentModal.hidden = true;
      syncConsentUI();
      flashSaved("Page reading kept off");
    });
  }
  if (consentToggleBtn) {
    consentToggleBtn.addEventListener("click", async () => {
      const nextGranted = !currentSettings?.consentGranted;
      currentSettings = await saveSettings({
        consentGranted: nextGranted,
        consentStatus: nextGranted ? "accepted" : "declined",
      });
      if (consentModal) consentModal.hidden = true;
      syncConsentUI();
      flashSaved(nextGranted ? "Page reading enabled" : "Page reading disabled");
    });
  }

  const triggerDownload = (content, filename, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportCsvBtn = document.getElementById("export-csv-btn");
  const exportTsvBtn = document.getElementById("export-tsv-btn");
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener("click", async () => {
      const cards = await getSavedCards();
      if (!cards.length) return;
      triggerDownload(exportSavedCardsCsv(cards), "nudge-saved-words.csv", "text/csv;charset=utf-8");
      flashSaved("Exported CSV");
    });
  }
  if (exportTsvBtn) {
    exportTsvBtn.addEventListener("click", async () => {
      const cards = await getSavedCards();
      if (!cards.length) return;
      triggerDownload(exportSavedCardsTsv(cards), "nudge-anki-deck.tsv", "text/tab-separated-values;charset=utf-8");
      flashSaved("Exported Anki TSV");
    });
  }

  const enterDashboard = async (initialTab = "overview") => {
    try {
      localStorage.setItem(ONBOARDED_KEY, "yes");
    } catch {
      // Ignore storage errors
    }
    showScreen("dashboard");
    syncAllUI();
    activateTab(initialTab);
    await renderPreviewCard();
    await renderSavedCards();
  };

  const openAccountTab = async (mode = "login") => {
    await enterDashboard("account");
    if (authEmail && !currentUser) {
      authEmail.focus();
      const targetEl = mode === "signup" ? emailSignupBtn : emailAuthForm;
      targetEl?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  getStartedBtn.addEventListener("click", () => enterDashboard("overview"));
  if (navWorkspaceBtn) navWorkspaceBtn.addEventListener("click", () => enterDashboard("overview"));
  if (aboutStartBtn) aboutStartBtn.addEventListener("click", () => enterDashboard("overview"));
  if (demoOpenBtn) demoOpenBtn.addEventListener("click", () => enterDashboard("overview"));
  if (navLoginBtn) navLoginBtn.addEventListener("click", () => enterDashboard("overview"));
  if (navSignupBtn) navSignupBtn.addEventListener("click", () => openAccountTab("signup"));
  if (navUserPill) navUserPill.addEventListener("click", () => openAccountTab("login"));

  const returnToLanding = () => {
    showScreen("intro");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const sidebarHomeBtn = document.getElementById("sidebar-home-btn");
  const dashHomeBtn = document.getElementById("dash-home-btn");
  if (sidebarHomeBtn) sidebarHomeBtn.addEventListener("click", returnToLanding);
  if (dashHomeBtn) dashHomeBtn.addEventListener("click", returnToLanding);

  if (watchDemoBtn) {
    watchDemoBtn.addEventListener("click", () => {
      const featuresEl = document.getElementById("features-section");
      featuresEl?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (landingDemoCard) {
        landingDemoCard.classList.add("is-highlighted");
        setTimeout(() => landingDemoCard.classList.remove("is-highlighted"), 1600);
      }
    });
  }

  document.querySelectorAll("[data-landing-nav]").forEach((link) => {
    link.addEventListener("click", () => {
      document.querySelectorAll("[data-landing-nav]").forEach((l) => l.classList.remove("active"));
      link.classList.add("active");
      if (link.getAttribute("data-go") === "languages-grid") {
        showScreen("wizard");
        setWizardStep(1);
      }
    });
  });

  const DEMO_BY_LEVEL = {
    Beginner: {
      phrase: "competition",
      translation: "競争 (きょうそう)",
      note: 'Everyday noun for a contest or rivalry. Pair with する (競争する) to mean "to compete".',
      exampleTarget: "彼は競争に勝ちました。",
      exampleEn: "He won the competition.",
    },
    Intermediate: {
      phrase: "take into account",
      translation: "考慮に入れる (こうりょにいれる)",
      note: "Natural B1–B2 expression meaning to consider a factor before deciding.",
      exampleTarget: "費用も考慮に入れる必要があります。",
      exampleEn: "We also need to take the cost into account.",
    },
    Advanced: {
      phrase: "break the ice",
      translation: "打ち解ける (うちとける)",
      note: "Idiomatic C1–C2 verb describing easing tension in an unfamiliar room.",
      exampleTarget: "冗談のおかげで場が打ち解けました。",
      exampleEn: "A quick joke helped break the ice.",
    },
  };
  let activeDemoExample = DEMO_BY_LEVEL.Beginner.exampleTarget;

  document.querySelectorAll("[data-demo-level]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lvl = btn.getAttribute("data-demo-level");
      const sample = DEMO_BY_LEVEL[lvl];
      if (!sample) return;
      document.querySelectorAll("[data-demo-level]").forEach((b) => b.classList.toggle("active", b === btn));
      if (demoPhraseEl) demoPhraseEl.textContent = sample.phrase;
      if (demoTranslationEl) demoTranslationEl.textContent = sample.translation;
      if (demoNoteEl) demoNoteEl.textContent = sample.note;
      if (demoExampleTargetEl) demoExampleTargetEl.textContent = sample.exampleTarget;
      if (demoExampleEnEl) demoExampleEnEl.textContent = sample.exampleEn;
      activeDemoExample = sample.exampleTarget;
    });
  });

  if (demoSpeakBtn) {
    demoSpeakBtn.addEventListener("click", () => {
      speakText(activeDemoExample, "ja");
    });
  }

  document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetTab = btn.getAttribute("data-jump-tab");
      if (targetTab) activateTab(targetTab);
    });
  });

  const switchLangBtn = document.getElementById("dash-switch-lang-btn");
  if (switchLangBtn) {
    switchLangBtn.addEventListener("click", () => activateTab("settings"));
  }

  const exploreLangsHotspot = document.getElementById("explore-langs-hotspot");
  if (exploreLangsHotspot) {
    exploreLangsHotspot.addEventListener("click", () => {
      showScreen("wizard");
      setWizardStep(1);
    });
  }

  if (viewAllLangsBtn) {
    viewAllLangsBtn.addEventListener("click", () => {
      showScreen("wizard");
      setWizardStep(1);
    });
  }
  document.querySelectorAll("[data-quick-lang]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const langId = btn.getAttribute("data-quick-lang");
      if (!langId) return;
      currentSettings = await saveSettings({ language: langId });
      applyTheme(langId);
      await enterDashboard("overview");
    });
  });
  wizardSkipBtn.addEventListener("click", () => enterDashboard("overview"));
  rerunIntroBtn.addEventListener("click", () => {
    showScreen("intro");
  });

  const wizardBackHomeBtn = document.getElementById("wizard-back-home-btn");
  const wizardHomeLink = document.getElementById("wizard-home-link");
  const wizardFeaturesLink = document.getElementById("wizard-features-link");
  const wizardLoginBtn = document.getElementById("wizard-login-btn");
  const wizardSignupBtn = document.getElementById("wizard-signup-btn");
  const wizardBrandHome = document.getElementById("wizard-brand-home");

  const goHome = () => showScreen("intro");
  if (wizardBackHomeBtn) wizardBackHomeBtn.addEventListener("click", goHome);
  if (wizardHomeLink) wizardHomeLink.addEventListener("click", goHome);
  if (wizardBrandHome) {
    wizardBrandHome.addEventListener("click", (e) => {
      e.preventDefault();
      goHome();
    });
  }
  if (wizardFeaturesLink) {
    wizardFeaturesLink.addEventListener("click", () => {
      showScreen("intro");
      document.getElementById("the-nudge-way")?.scrollIntoView({ behavior: "smooth" });
    });
  }
  if (wizardLoginBtn) wizardLoginBtn.addEventListener("click", () => openAccountTab("login"));
  if (wizardSignupBtn) wizardSignupBtn.addEventListener("click", () => openAccountTab("signup"));

  wizardNextBtn.addEventListener("click", async () => {
    if (wizardStep === 1) {
      currentSettings = await saveSettings({ language: currentSettings.language });
      await enterDashboard("overview");
      flashSaved();
      return;
    }
    setWizardStep(wizardStep + 1);
  });
  wizardBackBtn.addEventListener("click", () => setWizardStep(wizardStep - 1));
  wizardSaveBtn.addEventListener("click", async () => {
    const highlightsPerPage = clampHighlights(currentSettings.level, wizardHighlights.value);
    const maxPerDay = clampMaxPerDay(wizardMaxDay.value);
    currentSettings = await saveSettings({ highlightsPerPage, maxPerDay });
    await enterDashboard();
    flashSaved("Workspace ready");
  });

  wireSegmented(wizardLevelGroup, "level", () => syncAllUI());
  wireSegmented(wizardFocusGroup, "focus", () => syncAllUI());
  wireSegmented(levelGroup, "level", async () => {
    syncAllUI();
    await renderPreviewCard();
    flashSaved();
  });
  wireSegmented(focusGroup, "focus", () => {
    syncAllUI();
    flashSaved();
  });

  saveSettingsBtn.addEventListener("click", async () => {
    const highlightsPerPage = clampHighlights(currentSettings.level, highlightsInput.value);
    const maxPerDay = clampMaxPerDay(maxPerDayInput.value);
    currentSettings = await saveSettings({ highlightsPerPage, maxPerDay });
    syncAllUI();
    flashSaved("Saved");
  });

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
    currentSettings = await saveSettings({
      blockedSites: [...currentSettings.blockedSites, domain],
    });
    blockedInput.value = "";
    renderBlockedSites(currentSettings.blockedSites);
    flashSaved();
  });

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  });

  // Practice test handlers
  let reviewQueue = [];
  let reviewTotal = 0;
  let reviewCompleted = 0;

  const writingPanel = document.getElementById("test-writing-panel");
  const reviewPanel = document.getElementById("test-review-panel");
  const promptActionsBar = document.querySelector(".test-prompt-actions");
  const reviewEmpty = document.getElementById("review-empty");
  const reviewCardEl = document.getElementById("review-card");
  const reviewDoneEl = document.getElementById("review-done");
  const reviewDoneText = document.getElementById("review-done-text");
  const reviewProgress = document.getElementById("review-progress");
  const reviewFrontWord = document.getElementById("review-front-word");
  const reviewSpeakBtn = document.getElementById("review-speak-btn");
  const reviewRevealBtn = document.getElementById("review-reveal-btn");
  const reviewAnswerBox = document.getElementById("review-answer-box");
  const reviewBackPhrase = document.getElementById("review-back-phrase");
  const reviewBackNote = document.getElementById("review-back-note");
  const reviewBackExample = document.getElementById("review-back-example");
  const reviewAgainBtn = document.getElementById("review-again-btn");
  const reviewGotItBtn = document.getElementById("review-got-it-btn");
  const reviewRestartBtn = document.getElementById("review-restart-btn");

  const renderReviewStep = () => {
    if (!reviewPanel) return;
    if (reviewTotal === 0) {
      reviewEmpty.hidden = false;
      reviewCardEl.hidden = true;
      reviewDoneEl.hidden = true;
      return;
    }
    reviewEmpty.hidden = true;
    if (reviewQueue.length === 0) {
      reviewCardEl.hidden = true;
      reviewDoneEl.hidden = false;
      reviewDoneText.textContent = `Session complete! Reviewed ${reviewTotal} saved ${reviewTotal === 1 ? "word" : "words"}.`;
      return;
    }
    const card = reviewQueue[0];
    reviewDoneEl.hidden = true;
    reviewCardEl.hidden = false;
    reviewProgress.textContent = `${Math.min(reviewTotal, reviewCompleted + 1)} / ${reviewTotal}`;
    reviewFrontWord.textContent = card.translation || card.phrase;
    reviewFrontWord.lang = card.language || currentSettings.language || "en";
    reviewFrontWord.dir = (card.language || currentSettings.language) === "ar" ? "rtl" : "auto";
    reviewBackPhrase.textContent = card.phrase || "";
    reviewBackNote.textContent = card.rule || card.why || "";
    reviewBackExample.textContent = card.exampleTranslation
      ? `${card.example} — ${card.exampleTranslation}`
      : card.example || "";
    reviewRevealBtn.hidden = false;
    reviewAnswerBox.hidden = true;
  };

  const startReviewSession = async () => {
    const cards = await getSavedCards();
    reviewQueue = [...cards];
    reviewTotal = cards.length;
    reviewCompleted = 0;
    renderReviewStep();
  };

  if (reviewRevealBtn) {
    reviewRevealBtn.addEventListener("click", () => {
      reviewRevealBtn.hidden = true;
      reviewAnswerBox.hidden = false;
    });
  }
  if (reviewSpeakBtn) {
    reviewSpeakBtn.addEventListener("click", async () => {
      const card = reviewQueue[0];
      if (!card) return;
      await speakText(card.translation || card.phrase, card.language || currentSettings.language);
    });
  }
  if (reviewAgainBtn) {
    reviewAgainBtn.addEventListener("click", () => {
      if (reviewQueue.length > 1) {
        const current = reviewQueue.shift();
        reviewQueue.push(current);
      }
      renderReviewStep();
    });
  }
  if (reviewGotItBtn) {
    reviewGotItBtn.addEventListener("click", () => {
      reviewQueue.shift();
      reviewCompleted += 1;
      renderReviewStep();
    });
  }
  if (reviewRestartBtn) {
    reviewRestartBtn.addEventListener("click", () => startReviewSession());
  }

  document.querySelectorAll("[data-test-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-test-mode");
      activeTestMode = mode === "reply" ? "reply" : mode === "review" ? "review" : "translate";
      document.querySelectorAll("[data-test-mode]").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      const isReview = activeTestMode === "review";
      if (writingPanel) writingPanel.hidden = isReview;
      if (reviewPanel) reviewPanel.hidden = !isReview;
      if (promptActionsBar) promptActionsBar.hidden = isReview;
      if (isReview) {
        startReviewSession();
      } else {
        generateAndShowPrompt({ clearPrevious: true });
      }
    });
  });

  if (testSavedChip) {
    testSavedChip.addEventListener("click", async () => {
      useSavedWordForTest = !useSavedWordForTest;
      testSavedChip.setAttribute("aria-pressed", String(useSavedWordForTest));
      if (useSavedWordForTest) {
        await generateAndShowPrompt({ clearPrevious: true });
      } else if (testSavedWordBadge) {
        testSavedWordBadge.hidden = true;
      }
    });
  }

  if (testHintToggle) {
    testHintToggle.addEventListener("click", () => {
      const showing = !testPromptHint.hidden;
      testPromptHint.hidden = showing;
      testHintToggle.textContent = showing ? "Show hint" : "Hide hint";
    });
  }

  if (testTranslatePromptToggle) {
    testTranslatePromptToggle.addEventListener("click", () => {
      const showing = !testPromptTranslation.hidden;
      testPromptTranslation.hidden = showing;
      testTranslatePromptToggle.textContent = showing ? "Translate prompt" : "Hide translation";
    });
  }

  testNewPromptBtn.addEventListener("click", () => generateAndShowPrompt({ clearPrevious: true }));

  testCheckBtn.addEventListener("click", async () => {
    testError.hidden = true;
    const retryBtn = document.getElementById("test-retry-btn");
    const sourceBadge = document.getElementById("test-source-badge");
    if (retryBtn) retryBtn.hidden = true;
    if (sourceBadge) sourceBadge.hidden = true;
    const answer = testAnswerInput.value.trim();
    if (!answer) {
      testError.textContent = "Write a sentence or translation first.";
      testError.hidden = false;
      return;
    }
    testCheckBtn.disabled = true;
    testCheckBtn.textContent = "Checking...";
    testAccuracy.textContent = "…";
    if (testCorrectedLabel) {
      testCorrectedLabel.textContent =
        activeTestMode === "reply" ? "Natural reply" : "Natural translation";
    }
    testCorrected.textContent = "Evaluating your writing…";
    testSpeakBtn.hidden = true;
    testMistakesWrap.hidden = true;
    if (testGuideList) testGuideList.innerHTML = "";
    testResult.hidden = false;
    try {
      const res = await chrome.runtime.sendMessage({
        type: "EVALUATE_TEST",
        promptText: activeTestPrompt,
        userAnswer: answer,
        settings: currentSettings,
        options: { mode: activeTestMode },
      });
      if (!res?.ok) throw new Error(res?.error || "Could not evaluate answer.");
      testAccuracy.textContent = `${res.accuracy}%`;
      if (sourceBadge) {
        sourceBadge.textContent = res.source === "On-device" ? "On-device" : "Cloud";
        sourceBadge.hidden = false;
      }
      if (testCorrectedLabel) {
        testCorrectedLabel.textContent =
          activeTestMode === "reply" ? "Natural reply" : "Natural translation";
      }
      lastCorrectedText = res.corrected || answer;
      testCorrected.textContent = lastCorrectedText;
      testSpeakBtn.hidden = !canSpeakLanguage(currentSettings.language);
      testMistakesList.innerHTML = "";
      const mistakesToRender =
        Array.isArray(res.mistakes) && res.mistakes.length > 0
          ? res.mistakes
          : res.accuracy < 100
            ? [
              {
                wrong: "",
                right: "",
                reason:
                  res.guide ||
                  "Response did not fully match the prompt or target language.",
              },
            ]
            : [];
      if (mistakesToRender.length > 0) {
        testMistakesWrap.hidden = false;
        for (const m of mistakesToRender) {
          const li = document.createElement("li");
          li.className = "test-mistake-item";

          const txt = document.createElement("span");
          txt.textContent = m.wrong
            ? `"${m.wrong}" → "${m.right}": ${m.reason}`
            : m.reason;
          li.appendChild(txt);

          if (m.right) {
            const saveFixBtn = document.createElement("button");
            saveFixBtn.type = "button";
            saveFixBtn.className = "secondary-btn save-fix-btn";
            saveFixBtn.textContent = "Save fix";
            saveFixBtn.addEventListener("click", async () => {
              await saveCard(
                {
                  phrase: activeTestPrompt || m.wrong || m.right,
                  translation: m.right,
                  why: m.reason || "Saved from Practice test.",
                  rule: m.wrong ? `Replaced "${m.wrong}"` : "Practice test fix",
                  example: lastCorrectedText,
                  exampleTranslation: activeTestPrompt || "",
                },
                currentSettings.language
              );
              await renderSavedCards();
              saveFixBtn.textContent = "Saved ✓";
              saveFixBtn.disabled = true;
              if (currentUser) {
                try {
                  await syncCloudToUser();
                } catch {
                  // Ignore offline sync errors
                }
              }
            });
            li.appendChild(saveFixBtn);
          }

          testMistakesList.appendChild(li);
        }
      } else {
        testMistakesWrap.hidden = true;
      }
      if (testGuideList) {
        testGuideList.innerHTML = "";
        const steps = Array.isArray(res.howToSolve) && res.howToSolve.length
          ? res.howToSolve
          : res.guide
            ? [res.guide]
            : [];
        for (const step of steps) {
          const li = document.createElement("li");
          li.textContent = step;
          testGuideList.appendChild(li);
        }
      }
      testResult.hidden = false;
    } catch (err) {
      testResult.hidden = true;
      testError.textContent = err?.message || "Could not evaluate answer.";
      testError.hidden = false;
      if (retryBtn) {
        retryBtn.hidden = false;
        retryBtn.onclick = () => testCheckBtn.click();
      }
    } finally {
      testCheckBtn.disabled = false;
      testCheckBtn.textContent = "Check my writing";
    }
  });

  testClearBtn.addEventListener("click", () => {
    testAnswerInput.value = "";
    activeTestPrompt = "";
    testPromptBox.hidden = true;
    testResult.hidden = true;
    testError.hidden = true;
  });

  testSpeakBtn.addEventListener("click", () => {
    if (lastCorrectedText) {
      speakText(lastCorrectedText, currentSettings.language);
    }
  });

  // Account & Cloud Sync handlers
  const showAuthError = (msg) => {
    authError.textContent = msg;
    authError.hidden = false;
    authStatus.hidden = true;
  };
  const showAuthStatus = (msg) => {
    authStatus.textContent = msg;
    authStatus.hidden = false;
    authError.hidden = true;
  };

  const syncCloudToUser = async () => {
    if (!currentUser) return;
    const savedCards = await getSavedCards();
    await saveUserCloudData(currentUser.uid, {
      email: currentUser.email || "",
      settings: currentSettings,
      savedCards,
    });
    showAuthStatus("Synced to your cloud account.");
  };

  googleSigninBtn.addEventListener("click", async () => {
    authError.hidden = true;
    try {
      if (typeof chrome === "undefined" || !chrome.identity?.launchWebAuthFlow) {
        throw new Error("Google sign-in requires running inside Chrome extension.");
      }
      const manifest = chrome.runtime.getManifest();
      const clientId = manifest?.oauth2?.client_id;
      if (!clientId) {
        throw new Error(
          "Add your Google OAuth2 client_id under manifest.json -> oauth2.client_id (with Firebase Auth Google provider enabled) or use Email/Password below."
        );
      }
      const redirectUri = chrome.identity.getRedirectURL();
      const nonce = crypto.randomUUID();
      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}` +
        `&response_type=id_token&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&scope=${encodeURIComponent("openid email profile")}&nonce=${encodeURIComponent(nonce)}`;
      const responseUrl = await chrome.identity.launchWebAuthFlow({
        url: authUrl,
        interactive: true,
      });
      const hash = new URL(responseUrl).hash.substring(1);
      const idToken = new URLSearchParams(hash).get("id_token");
      if (!idToken) throw new Error("No ID token returned by Google.");
      await signInWithGoogleIdToken(idToken);
      showAuthStatus("Signed in with Google.");
    } catch (err) {
      showAuthError(err?.message || "Google sign-in failed.");
    }
  });

  emailAuthForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authError.hidden = true;
    try {
      await signInEmail(authEmail.value.trim(), authPassword.value);
      showAuthStatus("Signed in.");
    } catch (err) {
      showAuthError(err?.message || "Login failed.");
    }
  });

  emailSignupBtn.addEventListener("click", async () => {
    authError.hidden = true;
    try {
      await signUpEmail(authEmail.value.trim(), authPassword.value);
      showAuthStatus("Account created and signed in.");
    } catch (err) {
      showAuthError(err?.message || "Sign up failed.");
    }
  });

  syncNowBtn.addEventListener("click", async () => {
    try {
      await syncCloudToUser();
    } catch (err) {
      showAuthError(err?.message || "Sync failed.");
    }
  });

  signoutBtn.addEventListener("click", async () => {
    await signOutUser();
    await clearAllUserData();
    currentSettings = { ...DEFAULT_SETTINGS };
    syncAllUI();
    renderBlockedSites(currentSettings.blockedSites);
    await renderSavedCards();
    await refreshDailyUsage();
    showAuthStatus("Signed out and local data cleared.");
  });

  const forgotPasswordBtn = document.getElementById("forgot-password-btn");
  if (forgotPasswordBtn) {
    forgotPasswordBtn.addEventListener("click", async () => {
      authError.hidden = true;
      const email = authEmail.value.trim();
      if (!email) {
        showAuthError("Enter your email address above first.");
        return;
      }
      try {
        await sendPasswordReset(email);
        showAuthStatus(`Password reset email sent to ${email}.`);
      } catch (err) {
        showAuthError(err?.message || "Could not send password reset email.");
      }
    });
  }

  const deleteAccountBtn = document.getElementById("delete-account-btn");
  if (deleteAccountBtn) {
    deleteAccountBtn.addEventListener("click", async () => {
      if (!currentUser) return;
      const confirmed = window.confirm(
        "This permanently deletes your cloud data, your account, saved words, and local settings. Continue?"
      );
      if (!confirmed) return;
      deleteAccountBtn.disabled = true;
      try {
        await deleteUserCloudData(currentUser.uid);
        await deleteCurrentUser();
        await clearAllUserData();
        currentSettings = { ...DEFAULT_SETTINGS };
        syncAllUI();
        renderBlockedSites(currentSettings.blockedSites);
        await renderSavedCards();
        await refreshDailyUsage();
        showAuthStatus("Your account and data have been deleted.");
      } catch (err) {
        if (err?.code === "auth/requires-recent-login") {
          showAuthError("For security, please sign out, sign back in, and try deleting your account again.");
        } else {
          showAuthError(err?.message || "Could not delete account. Please try again.");
        }
      } finally {
        deleteAccountBtn.disabled = false;
      }
    });
  }
}

let dailyUsedCount = 0;

async function refreshDailyUsage() {
  dailyUsedCount = await getDailyHighlightCount();
  const rhythmStatusEl = document.getElementById("rhythm-status");
  if (rhythmStatusEl && currentSettings) {
    rhythmStatusEl.textContent = `${dailyUsedCount} / ${currentSettings.maxPerDay} today`;
  }
}

async function init() {
  currentSettings = await getSettings();
  dailyUsedCount = await getDailyHighlightCount();
  applyTheme(currentSettings.language);
  bindEvents();
  syncAllUI();
  renderBlockedSites(currentSettings.blockedSites);
  await renderPreviewCard();
  await renderSavedCards();

  if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local" && changes.nudge_daily_count) {
        refreshDailyUsage();
      }
      if (areaName === "local" && changes.nudge_saved_cards) {
        renderSavedCards();
      }
      if (areaName === "sync" && changes.maxPerDay) {
        currentSettings.maxPerDay = changes.maxPerDay.newValue ?? currentSettings.maxPerDay;
        refreshDailyUsage();
      }
    });
  }

  onUserAuthChanged(async (user) => {
    currentUser = user;
    accountSignedOut.hidden = Boolean(user);
    accountSignedIn.hidden = !user;
    if (landingAuthGuest) landingAuthGuest.hidden = Boolean(user);
    if (landingAuthUser) landingAuthUser.hidden = !user;
    if (user) {
      const label = user.email || user.displayName || "Account";
      if (navUserEmail) navUserEmail.textContent = label;
      if (navUserAvatar) navUserAvatar.textContent = label.trim().charAt(0).toUpperCase() || "N";
      accountUserSummary.textContent = `Signed in as ${user.email || user.displayName || user.uid}`;
      try {
        const cloud = await loadUserCloudData(user.uid);
        if (cloud?.settings) {
          currentSettings = await saveSettings(cloud.settings);
          syncAllUI();
          await renderPreviewCard();
        }
        if (Array.isArray(cloud?.savedCards)) {
          for (const c of cloud.savedCards) {
            await saveCard(c, c.language || currentSettings.language);
          }
          await renderSavedCards();
        }
      } catch {
        // Ignore offline Firestore load errors
      }
    }
  });

  let onboarded = false;
  try {
    onboarded = localStorage.getItem(ONBOARDED_KEY) === "yes";
  } catch {
    onboarded = false;
  }

  if (onboarded) {
    showScreen("dashboard");
  } else {
    showScreen("intro");
  }
}

function initHeritageMotion() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const petalsEl = document.getElementById("introPetals");
  if (petalsEl && !petalsEl.dataset.ready) {
    petalsEl.dataset.ready = "1";
    for (let i = 0; i < 16; i += 1) {
      const p = document.createElement("span");
      p.className = "petal";
      p.style.left = `${(i * 6.3 + ((i * 19) % 11)) % 100}%`;
      p.style.setProperty("--dur", `${9.5 + (i % 5) * 2.1}s`);
      p.style.setProperty("--delay", `${-((i * 1.37) % 12)}s`);
      p.style.setProperty("--drift", `${40 + ((i * 23) % 90)}px`);
      p.style.setProperty("--spin", `${220 + (i % 4) * 90}deg`);
      petalsEl.appendChild(p);
    }
  }

  const banner = document.getElementById("themeBanner");
  const canvas = document.getElementById("bannerFx");
  if (!banner || !canvas || canvas.dataset.ready) return;
  canvas.dataset.ready = "1";
  const g = canvas.getContext("2d");
  if (!g) return;

  const TH = {
    japanese: { k: ["petal", "petal", "spark"], c: ["#f7a8c0", "#f2c4d4", "#ffffff"], n: 38, s: 1 },
    french: { k: ["spark", "mote"], c: ["#d4a24c", "#f6d98a", "#ffffff"], n: 38, s: 0.8 },
    german: { k: ["leaf"], c: ["#c97b3a", "#d9a24a", "#8d9f5b"], n: 30, s: 0.9 },
    italian: { k: ["glint"], c: ["#e8b04e", "#f7d88a", "#fff4cc"], n: 20, s: 1, sweep: true },
    spanish: { k: ["ember", "spark"], c: ["#e8703a", "#f5a04a", "#ffd27a"], n: 40, s: 1.1 },
    korean: { k: ["orb"], c: ["#f2a7b8", "#9fd9d2", "#c9b6f0"], n: 14, s: 0.5 },
    chinese: { k: ["lantern", "ember"], c: ["#c8373f", "#e0604d", "#f0b13a"], n: 18, s: 0.8 },
    portuguese: { k: ["diamond", "glint"], c: ["#3f7fb5", "#8fc1e0", "#f7f3e8"], n: 30, s: 0.7, wave: true },
    arabic: { k: ["star", "mote"], c: ["#d9a441", "#f3dca0"], n: 34, s: 0.6 },
    hindi: { k: ["ember", "petal"], c: ["#f4a22b", "#ffcf5c", "#ff8a3d"], n: 36, s: 1 },
    russian: { k: ["snow"], c: ["#ffffff", "#dfeaf5"], n: 44, s: 0.9 },
    dutch: { k: ["petal"], c: ["#e4577a", "#f08fa0", "#ffd1dc"], n: 28, s: 0.8, sweep: true },
    greek: { k: ["leaf", "diamond"], c: ["#7fb58c", "#a8c98a", "#9cc9e0"], n: 30, s: 0.8, wave: true },
    turkish: { k: ["star", "spark"], c: ["#f3d88a", "#ffffff", "#e7c27b"], n: 34, s: 0.6, wave: true },
    sanskrit: { k: ["mote", "orb"], c: ["#e0b35a", "#f5dda0", "#f0a6b9"], n: 30, s: 0.6 },
  };

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W = 0;
  let H = 0;
  let cfg = null;
  let key = null;
  let parts = [];
  let last = 0;
  const RISE = { ember: 1, mote: 1, lantern: 1, orb: 1 };

  function size() {
    W = banner.clientWidth || 640;
    H = banner.clientHeight || 220;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  if (window.ResizeObserver) {
    new ResizeObserver(size).observe(banner);
  } else {
    window.addEventListener("resize", size);
  }
  size();

  function spawn(p, th, init) {
    const t = th.k[Math.floor(Math.random() * th.k.length)];
    p.t = t;
    p.c = th.c[Math.floor(Math.random() * th.c.length)];
    p.r =
      t === "mote" || t === "spark" || t === "star" || t === "glint"
        ? 1.4 + Math.random() * 2.2
        : 3 + Math.random() * 4.5;
    const rise = !!RISE[t];
    p.vy = (rise ? -1 : 1) * (0.3 + Math.random() * 0.5) * th.s;
    p.vx = (Math.random() - 0.5) * 0.35 * th.s;
    p.x = Math.random() * W;
    p.y = init ? Math.random() * H : rise ? H + 12 : -12;
    p.ph = Math.random() * 6.283;
    p.rot = Math.random() * 6.283;
    p.vr = (Math.random() - 0.5) * 0.04;
    return p;
  }

  function drawP(p, t) {
    const a = 0.55 + 0.45 * Math.sin(p.ph * 2 + t * 0.002);
    g.save();
    g.globalAlpha = 0.88;
    switch (p.t) {
      case "petal":
      case "leaf":
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillStyle = p.c;
        g.beginPath();
        g.ellipse(
          0,
          0,
          p.r * (p.t === "leaf" ? 1.5 : 1.25),
          p.r * (p.t === "leaf" ? 0.55 : 0.7),
          0,
          0,
          6.283
        );
        g.fill();
        break;
      case "snow":
        g.fillStyle = "#fff";
        g.globalAlpha = 0.9;
        g.beginPath();
        g.arc(p.x, p.y, p.r * 0.6, 0, 6.283);
        g.fill();
        break;
      case "spark":
        g.globalAlpha = a;
        g.fillStyle = p.c;
        g.shadowColor = p.c;
        g.shadowBlur = 10;
        g.beginPath();
        g.arc(p.x, p.y, p.r * 0.7, 0, 6.283);
        g.fill();
        break;
      case "star": {
        g.globalAlpha = a;
        g.strokeStyle = p.c;
        g.lineWidth = 1;
        const L = p.r * 2.6;
        g.beginPath();
        g.moveTo(p.x - L, p.y);
        g.lineTo(p.x + L, p.y);
        g.moveTo(p.x, p.y - L);
        g.lineTo(p.x, p.y + L);
        g.stroke();
        g.fillStyle = p.c;
        g.beginPath();
        g.arc(p.x, p.y, p.r * 0.5, 0, 6.283);
        g.fill();
        break;
      }
      case "glint":
        g.globalAlpha = 0.35 + 0.4 * a;
        g.strokeStyle = p.c;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x + p.r * 9, p.y - p.r * 1.6);
        g.stroke();
        break;
      case "ember":
      case "mote":
        g.globalAlpha = (p.t === "mote" ? 0.45 : 0.6) + 0.4 * a;
        g.fillStyle = p.c;
        g.shadowColor = p.c;
        g.shadowBlur = 12;
        g.beginPath();
        g.arc(p.x, p.y, p.r * 0.5, 0, 6.283);
        g.fill();
        break;
      case "orb": {
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 7);
        gr.addColorStop(0, p.c);
        gr.addColorStop(1, "rgba(255,255,255,0)");
        g.globalAlpha = 0.4;
        g.fillStyle = gr;
        g.beginPath();
        g.arc(p.x, p.y, p.r * 7, 0, 6.283);
        g.fill();
        break;
      }
      case "lantern": {
        const sw = Math.sin(p.ph) * 4;
        g.strokeStyle = "#8a4b3a";
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(p.x, p.y - p.r * 1.4);
        g.lineTo(p.x + sw * 0.3, p.y - p.r * 2.6);
        g.stroke();
        g.fillStyle = p.c;
        g.shadowColor = p.c;
        g.shadowBlur = 14;
        g.beginPath();
        g.ellipse(p.x + sw, p.y, p.r * 1.1, p.r * 1.4, 0, 0, 6.283);
        g.fill();
        break;
      }
      case "diamond":
        g.globalAlpha = a;
        g.fillStyle = p.c;
        g.translate(p.x, p.y);
        g.rotate(Math.PI / 4);
        g.fillRect(-p.r * 0.45, -p.r * 0.45, p.r * 0.9, p.r * 0.9);
        break;
    }
    g.restore();
  }

  function drawBackdrop(t) {
    if (cfg.wave) {
      for (let k = 0; k < 3; k += 1) {
        g.save();
        g.globalAlpha = 0.3 + 0.15 * Math.sin(t * 0.0018 + k);
        g.strokeStyle = "#ffffff";
        g.lineWidth = 2;
        g.beginPath();
        for (let x = 0; x <= W; x += 18) {
          const y = H * (0.8 + k * 0.065) + Math.sin(x * 0.018 + t * 0.0022 + k) * 3;
          if (x) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
        g.restore();
      }
    }
    if (cfg.sweep) {
      const x0 = ((t * 0.06) % (W + 400)) - 200;
      g.save();
      g.globalAlpha = 0.28;
      const gr = g.createLinearGradient(x0 - 140, 0, x0 + 140, H);
      gr.addColorStop(0, "rgba(255,255,255,0)");
      gr.addColorStop(0.5, "rgba(255,255,255,1)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.restore();
    }
  }

  function applyThemeParticles(cls) {
    const match = (cls || "")
      .split(/\s+/)
      .find((c) => c.startsWith("theme-") && c !== "theme-banner");
    const rawKey = match ? match.slice(6) : "japanese";
    const nextKey = getThemeSlug(rawKey);
    if (nextKey === key) return;
    key = nextKey;
    cfg = TH[nextKey] || TH.japanese;
    parts = [];
    for (let i = 0; i < cfg.n; i += 1) {
      parts.push(spawn({}, cfg, true));
    }
  }

  function loop(ts) {
    const dt = last ? Math.min(50, ts - last) : 16;
    last = ts;
    g.clearRect(0, 0, W, H);
    if (cfg) {
      drawBackdrop(ts);
      const f = dt / 16;
      for (let i = 0; i < parts.length; i += 1) {
        const p = parts[i];
        p.ph += 0.02 * f;
        p.x += (p.vx + Math.sin(p.ph) * 0.25) * f;
        p.y += p.vy * f;
        p.rot += p.vr * f;
        if (p.y < -24 || p.y > H + 24 || p.x < -24 || p.x > W + 24) {
          spawn(p, cfg, false);
        }
        drawP(p, ts);
      }
    }
    requestAnimationFrame(loop);
  }

  new MutationObserver(() => applyThemeParticles(banner.className)).observe(banner, {
    attributes: true,
    attributeFilter: ["class"],
  });
  applyThemeParticles(banner.className);
  requestAnimationFrame(loop);
}

function initSidebarResizer() {
  const shell = document.getElementById("dashboard-shell");
  const sidebar = shell?.querySelector(".sidebar");
  const resizer = document.getElementById("sidebar-resizer");
  if (!shell || !sidebar || !resizer) return;

  const SIDEBAR_KEY = "nudge_sidebar_w";
  const MIN_W = 72;
  const MAX_W = 320;
  const DEFAULT_W = 240;

  const applyWidth = (w) => {
    const clamped = Math.max(MIN_W, Math.min(MAX_W, Math.round(w)));
    shell.style.setProperty("--sidebar-w", `${clamped}px`);
    sidebar.classList.toggle("sidebar-compact", clamped <= 120);
    return clamped;
  };

  const saveWidth = (w) => {
    try {
      localStorage.setItem(SIDEBAR_KEY, String(w));
    } catch {
      // Ignore storage errors.
    }
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ [SIDEBAR_KEY]: w });
    }
  };

  try {
    const saved = Number(localStorage.getItem(SIDEBAR_KEY));
    if (Number.isFinite(saved) && saved >= MIN_W) {
      applyWidth(saved);
    }
  } catch {
    // Ignore storage errors.
  }

  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    chrome.storage.local.get([SIDEBAR_KEY], (res) => {
      const saved = Number(res?.[SIDEBAR_KEY]);
      if (Number.isFinite(saved) && saved >= MIN_W) {
        applyWidth(saved);
      }
    });
  }

  resizer.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    resizer.classList.add("is-dragging");
    document.body.style.userSelect = "none";
    resizer.setPointerCapture?.(event.pointerId);

    const onMove = (moveEvent) => {
      const rect = shell.getBoundingClientRect();
      applyWidth(moveEvent.clientX - rect.left);
    };

    const onUp = (upEvent) => {
      resizer.classList.remove("is-dragging");
      document.body.style.userSelect = "";
      resizer.releasePointerCapture?.(upEvent.pointerId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const finalW = parseInt(shell.style.getPropertyValue("--sidebar-w"), 10) || DEFAULT_W;
      saveWidth(finalW);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  resizer.addEventListener("dblclick", () => {
    const current = parseInt(shell.style.getPropertyValue("--sidebar-w"), 10) || DEFAULT_W;
    const next = current <= 120 ? DEFAULT_W : MIN_W;
    saveWidth(applyWidth(next));
  });
}

initHeritageMotion();
initSidebarResizer();
init();
