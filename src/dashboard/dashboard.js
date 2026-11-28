const STORAGE_KEY = "nudge_v1";
const SIDEBAR_KEY = "nudge_sidebar_w";

export const LANGS = [
  ["Japanese", "日本語", "あ", "Kyoto, sakura and Mount Fuji", "🌸", "japanese"],
  ["French", "Français", "É", "Parisian architecture", "⌁", "french"],
  ["German", "Deutsch", "Ä", "Black Forest and Bauhaus", "🌲", "german"],
  ["Italian", "Italiano", "イ", "Tuscany and the Mediterranean", "☀", "italian"],
  ["Spanish", "Español", "Ñ", "Spanish architecture", "✿", "spanish"],
  ["Korean", "한국어", "한", "Hanok architecture", "⌂", "korean"],
  ["Chinese", "中文", "文", "Traditional ink landscapes", "山", "chinese"],
  ["Portuguese", "Português", "ã", "Lisbon and Azulejo tiles", "▧", "portuguese"],
  ["Arabic", "العربية", "ع", "Geometric art and desert landscapes", "◇", "arabic"],
  ["Hindi", "हिन्दी", "ह", "Indian architecture and Jaipur", "✺", "hindi"],
  ["Russian", "Русский", "Я", "Moscow and winter landscapes", "❄", "russian"],
  ["Dutch", "Nederlands", "ĳ", "Tulips and Amsterdam canals", "🌷", "dutch"],
  ["Greek", "Ελληνικά", "Ω", "Aegean architecture", "◡", "greek"],
  ["Turkish", "Türkçe", "Ş", "Ottoman architecture and Istanbul", "☾", "turkish"],
  ["Sanskrit", "संस्कृत", "सं", "Classical manuscripts and temple architecture", "ॐ", "sanskrit"],
];

const LEVELS = [
  ["Beginner", "I’m just starting.", "Short sentences, common words and more guidance."],
  ["Intermediate", "I know the basics.", "Longer passages, varied vocabulary and contextual help."],
  ["Advanced", "I’m ready to go deeper.", "Natural, nuanced passages and fewer basic explanations."],
];

const PRACTICE_PROMPTS = {
  word: (langName) =>
    `Word practice: Write one word you have learned in ${langName}. Add its meaning if you know it.`,
  sentence: (langName) =>
    `Sentence practice: Write one complete sentence in ${langName} about your daily routine.`,
  paragraph: (langName) =>
    `Paragraph practice: Write a short paragraph in ${langName} (3–5 sentences) describing a place you like.`,
};

const HOME_WORDS = {
  Japanese: ["evening", "夕方 · yūgata", "The time of day from late afternoon until nightfall."],
  Hindi: ["evening", "शाम · shām", "The time of day from late afternoon until nightfall."],
  French: ["evening", "soir · swaʁ", "The time of day from late afternoon until nightfall."],
  Spanish: ["evening", "tarde · tar·de", "The time of day from late afternoon until nightfall."],
  German: ["evening", "Abend · ah·bent", "The time of day from late afternoon until nightfall."],
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function createDefaultState() {
  return {
    target: "Japanese",
    mother: "English",
    level: "Beginner",
    onboardDone: false,
    highlightsPerPage: 25,
    dailyLimit: 50,
    words: [],
    completed: [],
    history: [],
    notes: [],
    practiceAttempts: [],
    activity: [],
    daily: { date: today(), explored: 0 },
    name: "Learner",
  };
}

let state = loadLocalState();
let selectedLang = state.target || "Japanese";
let currentPage = "landing";
let practiceMode = "word";
let toastTimer = null;
let bannerParticleController = null;

function getLang(name) {
  return LANGS.find((item) => item[0] === name) || LANGS[0];
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function loadLocalState() {
  const defaults = createDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...defaults, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore storage errors outside browser context.
  }
  return defaults;
}

function persistState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore localStorage quota/privacy errors.
  }

  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    chrome.storage.local.set({
      [STORAGE_KEY]: state,
      nudgeTarget: state.target,
      nudgeLevel: state.level,
    });
  }
}

function hydrateFromChromeStorage() {
  if (typeof chrome === "undefined" || !chrome.storage?.local) {
    return;
  }
  chrome.storage.local.get([STORAGE_KEY, "nudgeTarget", "nudgeLevel"], (result) => {
    if (chrome.runtime?.lastError) {
      return;
    }
    const defaults = createDefaultState();
    const stored = result?.[STORAGE_KEY];
    if (stored && typeof stored === "object") {
      state = { ...defaults, ...stored };
    }
    if (typeof result?.nudgeTarget === "string" && result.nudgeTarget) {
      state.target = result.nudgeTarget;
    }
    if (typeof result?.nudgeLevel === "string" && result.nudgeLevel) {
      state.level = result.nudgeLevel;
    }
    selectedLang = state.target || "Japanese";
    if (currentPage === "languages") {
      renderLanguages();
    } else if (currentPage === "onboarding") {
      renderOnboarding();
    } else if (currentPage === "app") {
      renderApp();
    }
  });
}

function showToast(message) {
  const toastEl = document.getElementById("toast");
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2600);
}

function showPage(id) {
  const targetPage = document.getElementById(id);
  if (!targetPage) return;

  document.querySelectorAll(".page").forEach((page) => {
    page.classList.remove("active");
  });
  targetPage.classList.add("active");
  currentPage = id;

  const homeReturn = document.getElementById("globalHomeReturn");
  if (homeReturn) {
    targetPage.appendChild(homeReturn);
  }

  if (id === "languages") {
    renderLanguages();
  } else if (id === "onboarding") {
    renderOnboarding();
  } else if (id === "app") {
    renderApp();
    showSection("home");
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderLanguages() {
  const grid = document.getElementById("languageGrid");
  const selectedText = document.getElementById("selectedLanguageText");
  const continueBtn = document.getElementById("languageContinue");
  if (!grid) return;

  grid.innerHTML = "";
  LANGS.forEach((langItem) => {
    const [name, nativeName, , , , slug] = langItem;
    const card = document.createElement("button");
    card.type = "button";
    card.className = "lang-card" + (selectedLang === name ? " selected" : "");
    card.setAttribute("aria-pressed", selectedLang === name ? "true" : "false");

    const check = document.createElement("span");
    check.className = "check";
    check.textContent = "✓";

    const thumbWrap = document.createElement("div");
    thumbWrap.className = "heritage-thumb-wrap";

    const thumb = document.createElement("img");
    thumb.className = "heritage-thumb";
    thumb.src = `assets/heritage/${slug}.jpg`;
    thumb.alt = `${name} cultural heritage watercolor`;
    thumb.loading = "lazy";
    thumbWrap.appendChild(thumb);

    const title = document.createElement("strong");
    title.textContent = name;

    const subtitle = document.createElement("small");
    subtitle.textContent = nativeName;

    card.append(check, thumbWrap, title, subtitle);
    card.addEventListener("click", () => {
      selectedLang = name;
      state.target = name;
      persistState();
      renderLanguages();
    });

    grid.appendChild(card);
  });

  if (selectedText) {
    selectedText.textContent = selectedLang
      ? `Selected: ${selectedLang}`
      : "Choose one language to continue.";
  }
  if (continueBtn) {
    continueBtn.disabled = !selectedLang;
  }
}

function beginOnboarding() {
  state.target = selectedLang || "Japanese";
  persistState();
  showPage("onboarding");
}

function renderOnboarding() {
  const eyebrow = document.getElementById("onboardEyebrow");
  const title = document.getElementById("onboardTitle");
  const lead = document.getElementById("onboardLead");
  const mascot = document.getElementById("onboardMascot");
  const choicesEl = document.getElementById("onboardChoices");
  const nextBtn = document.getElementById("onboardNext");

  if (eyebrow) eyebrow.textContent = "Your starting point · 1 of 1";
  if (title) title.textContent = "Choose your learning level.";
  if (lead) {
    lead.textContent =
      "This choice changes the difficulty of the reading itself—not just your profile label.";
  }
  if (mascot) {
    mascot.src = "assets/landing/mascot.png";
  }

  document.querySelectorAll("#stepper span").forEach((step) => {
    step.classList.add("done");
  });

  if (choicesEl) {
    choicesEl.innerHTML = "";
    const grid = document.createElement("div");
    grid.className = "choice-grid";

    LEVELS.forEach(([levelName, shortLead, desc]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice" + (state.level === levelName ? " selected" : "");
      btn.setAttribute("aria-pressed", state.level === levelName ? "true" : "false");

      const strong = document.createElement("strong");
      strong.textContent = levelName;

      const small = document.createElement("small");
      small.textContent = `${shortLead} ${desc}`;

      btn.append(strong, small);
      btn.addEventListener("click", () => {
        state.level = levelName;
        persistState();
        renderOnboarding();
      });

      grid.appendChild(btn);
    });

    choicesEl.appendChild(grid);
  }

  if (nextBtn) {
    nextBtn.textContent = "Start Learning →";
  }
}

function countUp(el) {
  if (!el || el._animating) return;
  const txt = el.textContent;
  const match = txt.match(/^\s*(-?\d+)/);
  if (!match) return;
  if (el._shown === txt) return;
  el._shown = txt;

  const reduce =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;

  const target = parseInt(match[1], 10);
  const suffix = txt.slice(match[0].length);
  let start = null;
  const dur = 900;
  el._animating = true;
  el.textContent = `0${suffix}`;

  function step(ts) {
    if (!start) start = ts;
    const progress = Math.min(1, (ts - start) / dur);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = `${Math.round(target * eased)}${suffix}`;
    if (progress < 1) {
      requestAnimationFrame(step);
    } else {
      el.textContent = txt;
      el._animating = false;
    }
  }
  requestAnimationFrame(step);
}

function calcStreak() {
  const days = [...new Set((state.activity || []).map((a) => a.at.slice(0, 10)))]
    .sort()
    .reverse();
  if (!days.length) return 0;
  let streak = 0;
  const d = new Date(today());
  if (!days.includes(today())) {
    d.setDate(d.getDate() - 1);
  }
  for (const day of days) {
    const expected = d.toISOString().slice(0, 10);
    if (day === expected) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else if (day < expected) {
      break;
    }
  }
  return streak;
}

function themeDashboard() {
  const [name, nativeName, , heritageDesc, symbol, slug] = getLang(state.target);
  const langEl = document.getElementById("dashboardLanguage");
  const banner = document.getElementById("themeBanner");
  const labelEl = document.getElementById("themeLabel");
  const symbolEl = document.getElementById("themeSymbol");
  const levelEl = document.getElementById("profileLevel");
  const nameEl = document.getElementById("profileName");
  const initialEl = document.getElementById("profileInitial");

  if (langEl) langEl.textContent = `${name} · ${nativeName}`.toUpperCase();
  if (banner) {
    banner.className = `theme-banner theme-${slug} heritage-live`;
    banner.style.backgroundImage = `linear-gradient(90deg, rgba(255, 250, 246, 0.94) 0%, rgba(255, 250, 246, 0.82) 42%, rgba(255, 250, 246, 0.12) 100%), url(assets/heritage/${slug}.jpg)`;
  }
  if (labelEl) labelEl.textContent = heritageDesc;
  if (symbolEl) symbolEl.textContent = symbol;
  if (levelEl) levelEl.textContent = state.level;
  if (nameEl) nameEl.textContent = state.name || "My learning space";
  if (initialEl) initialEl.textContent = (state.name || "L")[0].toUpperCase();

  bannerParticleController?.applyTheme(`theme-${slug}`);
}

function renderApp() {
  themeDashboard();
  if (!state.daily || state.daily.date !== today()) {
    state.daily = { date: today(), explored: 0 };
  }

  const savedCount = (state.words || []).filter((w) => w.lang === state.target).length;
  const highlightsPerPage = Number(state.highlightsPerPage) || 25;
  const dailyLimit = Number(state.dailyLimit) || 50;

  const pillEl = document.getElementById("dashActivePill");
  if (pillEl) pillEl.textContent = `${state.target} · ${state.level}`;

  const highlightsEl = document.getElementById("highlightsStat");
  const savedEl = document.getElementById("savedStat");
  const dailyLimitEl = document.getElementById("dailyLimitStat");

  if (highlightsEl) {
    highlightsEl.textContent = String(highlightsPerPage);
    countUp(highlightsEl);
  }
  if (savedEl) {
    savedEl.textContent = String(savedCount);
    countUp(savedEl);
  }
  if (dailyLimitEl) {
    dailyLimitEl.textContent = String(dailyLimit);
    countUp(dailyLimitEl);
  }

  const rhythmLevelTag = document.getElementById("rhythmLevelTag");
  const rhythmSummary = document.getElementById("rhythmSummary");
  const rhythmLangVal = document.getElementById("rhythmLangVal");
  const rhythmLevelVal = document.getElementById("rhythmLevelVal");
  const goalEl = document.getElementById("goalText");

  if (rhythmLevelTag) rhythmLevelTag.textContent = (state.level || "Beginner").toUpperCase();
  if (rhythmSummary) {
    rhythmSummary.textContent = `Showing up to ${highlightsPerPage} highlights per page in ${state.target} with ${state.level.toLowerCase()} contextual support.`;
  }
  if (rhythmLangVal) rhythmLangVal.textContent = state.target;
  if (rhythmLevelVal) rhythmLevelVal.textContent = state.level;
  if (goalEl) goalEl.textContent = `${state.daily.explored} words explored today`;

  const word = HOME_WORDS[state.target] || [
    "evening",
    `${getLang(state.target)[1]} · ${getLang(state.target)[2]}`,
    "The time of day from late afternoon until nightfall.",
  ];
  const homeWord = document.getElementById("homeWord");
  const homeWordNative = document.getElementById("homeWordNative");
  const homeWordMeaning = document.getElementById("homeWordMeaning");
  const explainNote = document.getElementById("homeWordExplain");
  if (homeWord) homeWord.textContent = word[0];
  if (homeWordNative) homeWordNative.textContent = word[1];
  if (homeWordMeaning) homeWordMeaning.textContent = word[2];
  if (explainNote) explainNote.hidden = true;

  const statusEl = document.getElementById("contentStatus");
  if (statusEl) {
    statusEl.textContent = `${state.target} cultural theme is active. Reading and dictionary packs are marked for native-speaker review before release.`;
  }

  updatePracticePrompt();
}

function showSection(section) {
  document.querySelectorAll(".app-section").forEach((el) => {
    el.hidden = true;
  });
  const target = document.getElementById(`section-${section}`);
  if (target) target.hidden = false;

  document.querySelectorAll(".side-nav button").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.section === section);
  });

  if (section === "reading") renderReadingLibrary();
  if (section === "progress") renderProgress();
  if (section === "vocabulary") renderVocabulary();
  if (section === "practice") {
    updatePracticePrompt();
    renderPracticeHistory();
  }
  if (section === "settings") renderSettings();

  document.getElementById("sidebar")?.classList.remove("mobile-open");
}

function renderReadingLibrary() {
  const el = document.getElementById("readingLibrary");
  if (!el) return;
  el.innerHTML = `<div class="panel" style="grid-column:1/-1"><img class="mascot-side" src="assets/landing/mascot.png" alt="Nudge mascot" style="float:none;display:block;margin:0 auto 12px"><h3>This reading shelf is being prepared.</h3><p class="muted">We have not added a reviewed ${escapeHtml(state.target)} reading pack yet. We will not substitute unverified translations.</p></div>`;
}

function renderProgress() {
  const metricsEl = document.getElementById("metrics");
  const goalEl = document.getElementById("progressGoalText");
  const listEl = document.getElementById("activityList");

  const metrics = [
    ["Words explored", (state.activity || []).filter((a) => a.type === "explored").length],
    ["Words saved", (state.words || []).length],
    ["Stories completed", (state.completed || []).length],
    ["Reading streak", `${calcStreak()} days`],
  ];
  if (metricsEl) {
    metricsEl.innerHTML = metrics
      .map(
        ([label, val]) =>
          `<div class="metric"><span class="muted">${escapeHtml(label)}</span><strong>${escapeHtml(val)}</strong></div>`
      )
      .join("");
  }
  if (goalEl) {
    goalEl.textContent = `${state.daily?.explored || 0} words explored today.`;
  }
  if (listEl) {
    const items = (state.activity || []).slice(0, 12);
    listEl.innerHTML = items.length
      ? items
          .map(
            (a) =>
              `<div class="reading-row"><span>${escapeHtml(a.type === "practice" ? `Practiced ${a.mode} (${a.lang})` : `${a.type} ${a.word || a.title || ""}`)}</span><small class="muted">${new Date(a.at).toLocaleString()}</small></div>`
          )
          .join("")
      : '<div class="empty">Your learning activity will appear here as you use Nudge.</div>';
  }
}

function renderVocabulary() {
  const q = (document.getElementById("vocabSearch")?.value || "").toLowerCase();
  const filter = document.getElementById("vocabFilter")?.value || "all";
  const el = document.getElementById("vocabContent");
  if (!el) return;

  const arr = (state.words || []).filter(
    (w) =>
      w.lang === state.target &&
      `${w.word} ${w.meaning} ${w.pron}`.toLowerCase().includes(q) &&
      (filter === "all" || w.status === filter)
  );
  if (!arr.length) {
    el.innerHTML =
      '<div class="empty">No saved words here yet. Explore a word while reading and save it to begin.</div>';
    return;
  }

  el.innerHTML = `<table class="vocab-table"><thead><tr><th>Word</th><th>Meaning</th><th>Pronunciation</th><th>Status</th></tr></thead><tbody>${arr
    .map(
      (w) =>
        `<tr><td><strong>${escapeHtml(w.word)}</strong></td><td>${escapeHtml(w.meaning)}</td><td>${escapeHtml(w.pron)}</td><td>${escapeHtml(w.status)}</td></tr>`
    )
    .join("")}</tbody></table>`;
}

function updatePracticePrompt() {
  const promptEl = document.getElementById("practicePrompt");
  if (promptEl) {
    const builder = PRACTICE_PROMPTS[practiceMode] || PRACTICE_PROMPTS.word;
    promptEl.textContent = builder(state.target);
  }
  document.querySelectorAll("[data-practice-mode]").forEach((btn) => {
    btn.classList.toggle("selected", btn.dataset.practiceMode === practiceMode);
  });
}

function renderPracticeHistory() {
  const arr = state.practiceAttempts || [];
  const countEl = document.getElementById("practiceHistoryCount");
  const listEl = document.getElementById("practiceHistory");
  if (countEl) {
    countEl.textContent = `${arr.length} attempt${arr.length === 1 ? "" : "s"}`;
  }
  if (!listEl) return;

  if (!arr.length) {
    listEl.innerHTML = '<div class="empty">Your submitted practice attempts will appear here.</div>';
    return;
  }

  listEl.innerHTML = arr
    .slice(0, 20)
    .map((a) => {
      const modeTitle = a.mode[0].toUpperCase() + a.mode.slice(1);
      const preview = escapeHtml(a.answer.slice(0, 150)) + (a.answer.length > 150 ? "…" : "");
      return `<div class="practice-history-item"><div><strong>${escapeHtml(modeTitle)} practice</strong><p class="muted" style="margin:4px 0">${preview}</p><small class="muted">${escapeHtml(a.language)} · ${new Date(a.at).toLocaleString()}</small></div><span class="practice-badge">Submitted · review pending</span></div>`;
    })
    .join("");
}

function submitPractice() {
  const answerEl = document.getElementById("practiceAnswer");
  const feedbackEl = document.getElementById("practiceFeedback");
  if (!answerEl || !feedbackEl) return;

  const answer = answerEl.value.trim();
  if (!answer) {
    showToast("Write an answer before submitting.");
    return;
  }

  const words = answer.split(/\s+/).filter(Boolean).length;
  const tips = [];
  if (practiceMode === "word") {
    tips.push("Check the spelling and pronunciation against a trusted dictionary.");
    tips.push("Try using this word in a sentence to show how it works in context.");
  } else if (practiceMode === "sentence") {
    tips.push("Check that the sentence expresses one clear idea.");
    tips.push(
      `Review word order, verb form, particles or agreement as appropriate for ${state.target}.`
    );
    tips.push("Check punctuation and spelling.");
  } else {
    tips.push("Make sure the paragraph has a clear main idea.");
    tips.push("Connect your sentences naturally and avoid repeating the same words.");
    tips.push("Review grammar, spelling and punctuation throughout.");
  }

  if (practiceMode === "paragraph" && words < 20) {
    tips.unshift("Your paragraph is quite short; try expanding it to 3–5 connected sentences.");
  }
  if (practiceMode === "sentence" && words < 3) {
    tips.unshift("Your response may be too short for a complete sentence.");
  }

  const attempt = {
    mode: practiceMode,
    answer,
    language: state.target,
    level: state.level,
    at: new Date().toISOString(),
    wordCount: words,
  };
  state.practiceAttempts = state.practiceAttempts || [];
  state.practiceAttempts.unshift(attempt);
  state.activity = state.activity || [];
  state.activity.unshift({
    type: "practice",
    mode: practiceMode,
    lang: state.target,
    at: attempt.at,
  });
  persistState();

  feedbackEl.innerHTML = `<div class="practice-feedback-card"><div class="eyebrow">Submission received</div><h3>Practice saved — accuracy review pending</h3><p class="muted">Your ${escapeHtml(practiceMode)} response has been saved. A reliable correctness verdict and corrected version are not available offline yet.</p><div class="status-note"><strong>Your response</strong><p style="margin:7px 0 0;white-space:pre-wrap">${escapeHtml(answer)}</p></div><h3 style="margin-top:18px">Ways to improve</h3><ul>${tips
    .map((t) => `<li style="margin:7px 0">${escapeHtml(t)}</li>`)
    .join("")}</ul></div>`;

  renderPracticeHistory();
  showToast("Practice attempt saved.");
}

function renderSettings() {
  const targetSel = document.getElementById("settingTarget");
  const levelSel = document.getElementById("settingLevel");
  if (targetSel) {
    targetSel.innerHTML = LANGS.map(
      (l) => `<option value="${escapeHtml(l[0])}" ${state.target === l[0] ? "selected" : ""}>${escapeHtml(l[0])}</option>`
    ).join("");
  }
  if (levelSel) {
    levelSel.value = state.level || "Beginner";
  }
}

function initBannerParticles() {
  const banner = document.getElementById("themeBanner");
  const canvas = document.getElementById("bannerFx");
  const reduce =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!banner || !canvas || reduce) return null;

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

  const g = canvas.getContext("2d");
  if (!g) return null;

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
    H = banner.clientHeight || 176;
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
        g.ellipse(0, 0, p.r * (p.t === "leaf" ? 1.5 : 1.25), p.r * (p.t === "leaf" ? 0.55 : 0.7), 0, 0, 6.283);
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
      for (let k = 0; k < 3; k++) {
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

  function loop(ts) {
    const dt = last ? Math.min(50, ts - last) : 16;
    last = ts;
    g.clearRect(0, 0, W, H);
    if (cfg) {
      drawBackdrop(ts);
      const f = dt / 16;
      for (let i = 0; i < parts.length; i++) {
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

  function applyTheme(cls) {
    const match = (cls || "").split(/\s+/).find((c) => c.startsWith("theme-") && c !== "theme-banner");
    const nextKey = match ? match.slice(6) : "japanese";
    if (nextKey === key) return;
    key = nextKey;
    cfg = TH[nextKey] || TH.japanese;
    parts = [];
    for (let i = 0; i < cfg.n; i++) {
      parts.push(spawn({}, cfg, true));
    }
    banner.classList.remove("bn-swap");
    void banner.offsetWidth;
    banner.classList.add("bn-swap");
    setTimeout(() => banner.classList.remove("bn-swap"), 1000);
  }

  applyTheme(banner.className);
  requestAnimationFrame(loop);
  return { applyTheme };
}

function initSidebarResizer() {
  const shell = document.getElementById("appShell");
  const sidebar = document.getElementById("sidebar");
  const resizer = document.getElementById("sidebarResizer");
  if (!shell || !sidebar || !resizer) return;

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

function initPetals() {
  const petalsEl = document.getElementById("introPetals");
  if (!petalsEl || petalsEl.childElementCount > 0) return;

  const petalSpecs = [
    { left: "11%", top: "4%", dx: "-14px", dy: "85px", rot: "64deg", dur: "9.5s", delay: "0s" },
    { left: "18%", top: "7%", dx: "22px", dy: "95px", rot: "-48deg", dur: "11s", delay: "1.4s" },
    { left: "26%", top: "3%", dx: "-18px", dy: "90px", rot: "82deg", dur: "10.2s", delay: "2.8s" },
    { left: "34%", top: "5%", dx: "16px", dy: "80px", rot: "-72deg", dur: "12s", delay: "4.1s" },
    { left: "15%", top: "12%", dx: "28px", dy: "78px", rot: "52deg", dur: "8.8s", delay: "5.3s" },
    { left: "29%", top: "9%", dx: "-24px", dy: "88px", rot: "-60deg", dur: "10.8s", delay: "6.6s" },
    { left: "22%", top: "2%", dx: "12px", dy: "98px", rot: "95deg", dur: "11.5s", delay: "7.9s" },
  ];

  petalSpecs.forEach((p) => {
    const span = document.createElement("span");
    span.className = "petal";
    span.style.left = p.left;
    span.style.top = p.top;
    span.style.setProperty("--dx", p.dx);
    span.style.setProperty("--dy", p.dy);
    span.style.setProperty("--rot", p.rot);
    span.style.animationDuration = p.dur;
    span.style.animationDelay = p.delay;
    petalsEl.appendChild(span);
  });
}

function initDashboard() {
  initPetals();
  renderLanguages();
  bannerParticleController = initBannerParticles();
  initSidebarResizer();
  hydrateFromChromeStorage();

  document.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      const target = event.currentTarget.dataset.go;
      if (target === "languages") {
        showPage("languages");
      } else if (target === "onboarding") {
        beginOnboarding();
      } else if (target === "landing") {
        showPage("landing");
      } else if (target === "features" || target === "about") {
        if (currentPage !== "landing") {
          showPage("landing");
        }
        document.getElementById(target)?.scrollIntoView({ behavior: "smooth" });
      }
    });
  });

  document.getElementById("startBtn")?.addEventListener("click", () => showPage("languages"));
  document.getElementById("introGetStarted")?.addEventListener("click", () => showPage("languages"));
  document.getElementById("exploreBtn")?.addEventListener("click", () => showPage("languages"));
  document.getElementById("languageContinue")?.addEventListener("click", beginOnboarding);
  document.getElementById("onboardBack")?.addEventListener("click", () => showPage("languages"));

  document.getElementById("onboardNext")?.addEventListener("click", () => {
    state.onboardDone = true;
    state.target = selectedLang || "Japanese";
    state.mother = state.mother || "English";
    persistState();
    showToast(`Saved ${state.target} · ${state.level}`);
    showPage("app");
  });

  document.querySelectorAll(".side-nav button[data-section]").forEach((btn) => {
    btn.addEventListener("click", () => showSection(btn.dataset.section));
  });

  document.getElementById("mobileMenu")?.addEventListener("click", () => {
    document.getElementById("sidebar")?.classList.toggle("mobile-open");
  });

  document.getElementById("switchLanguage")?.addEventListener("click", () => {
    persistState();
    showPage("languages");
  });

  document.getElementById("openPracticeBtn")?.addEventListener("click", () => showSection("practice"));
  document.getElementById("adjustPrefsBtn")?.addEventListener("click", () => showSection("settings"));

  document.getElementById("speakHomeWord")?.addEventListener("click", () => {
    const nativeText = document.getElementById("homeWordNative")?.textContent?.split("·")[0]?.trim();
    const wordText = nativeText || document.getElementById("homeWord")?.textContent || "evening";
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(wordText));
    } else {
      showToast(`Pronunciation: ${wordText}`);
    }
  });

  document.getElementById("saveHomeWord")?.addEventListener("click", () => {
    const word = document.getElementById("homeWord")?.textContent || "evening";
    const nativeInfo = document.getElementById("homeWordNative")?.textContent || "";
    const meaning = document.getElementById("homeWordMeaning")?.textContent || "";
    state.words = state.words || [];
    if (state.words.some((w) => w.word === word && w.lang === state.target)) {
      showToast("This word is already saved.");
      return;
    }
    state.words.push({
      word,
      pron: nativeInfo,
      meaning,
      lang: state.target,
      status: "saved",
      savedAt: new Date().toISOString(),
    });
    state.daily.explored = (state.daily?.explored || 0) + 1;
    state.activity = state.activity || [];
    state.activity.unshift({
      type: "explored",
      word,
      lang: state.target,
      at: new Date().toISOString(),
    });
    persistState();
    renderApp();
    showToast(`Saved "${word}" to your vocabulary.`);
  });

  document.getElementById("explainHomeWord")?.addEventListener("click", () => {
    const explainEl = document.getElementById("homeWordExplain");
    if (!explainEl) return;
    const isHidden = explainEl.hidden;
    if (isHidden) {
      const nativeInfo = document.getElementById("homeWordNative")?.textContent || "";
      explainEl.textContent = `${state.target} (${nativeInfo}) — Used naturally in everyday conversation and reading passages.`;
    }
    explainEl.hidden = !isHidden;
  });

  document.getElementById("vocabSearch")?.addEventListener("input", renderVocabulary);
  document.getElementById("vocabFilter")?.addEventListener("change", renderVocabulary);

  document.querySelectorAll("[data-practice-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      practiceMode = btn.dataset.practiceMode;
      updatePracticePrompt();
      const fb = document.getElementById("practiceFeedback");
      if (fb) fb.innerHTML = "";
    });
  });

  document.getElementById("practiceAnswer")?.addEventListener("input", (event) => {
    const countEl = document.getElementById("practiceCount");
    if (countEl) countEl.textContent = `${event.target.value.length} characters`;
  });

  document.getElementById("submitPractice")?.addEventListener("click", submitPractice);
  document.getElementById("clearPractice")?.addEventListener("click", () => {
    const answerEl = document.getElementById("practiceAnswer");
    const countEl = document.getElementById("practiceCount");
    const fb = document.getElementById("practiceFeedback");
    if (answerEl) answerEl.value = "";
    if (countEl) countEl.textContent = "0 characters";
    if (fb) fb.innerHTML = "";
  });

  document.getElementById("saveSettings")?.addEventListener("click", () => {
    const targetSel = document.getElementById("settingTarget");
    const levelSel = document.getElementById("settingLevel");
    if (targetSel) {
      state.target = targetSel.value;
      selectedLang = state.target;
    }
    if (levelSel) {
      state.level = levelSel.value;
    }
    persistState();
    renderApp();
    showSection("home");
    showToast("Your preferences have been saved.");
  });

  document.getElementById("globalHomeReturn")?.addEventListener("click", () => {
    if (currentPage !== "landing") {
      showPage("landing");
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initDashboard);
} else {
  initDashboard();
}
