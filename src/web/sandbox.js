import { THEMES } from "../shared/themes.js";
import { canSpeakLanguage, speakText } from "../shared/speech.js";
import { getSettings, getSavedCards, saveCard, removeSavedCard, makeCardId } from "../shared/storage.js";

const SAMPLE_ARTICLES = {
  science: {
    title: "Science — How Curiosity Drives Discovery",
    text: "Breakthroughs rarely happen overnight; instead, researchers test small hypotheses, notice unexpected patterns, and refine their methods until a complex idea becomes crystal clear.",
  },
  travel: {
    title: "Travel — Walking Through Florence",
    text: "Across the stone bridge, street musicians tune their violins as warm sunlight hits the terracotta roofs. Travelers pause beside small bookshops to admire handwritten notebooks and old maps.",
  },
  tech: {
    title: "Tech — Calm Interfaces in a Noisy World",
    text: "Thoughtful software respects your attention by surfacing helpful context only when you ask for it, turning everyday reading into an effortless habit.",
  },
};

const THEME_SLUGS = {
  ja: "japanese", japanese: "japanese",
  de: "german", german: "german",
  es: "spanish", spanish: "spanish",
  sa: "sanskrit", sanskrit: "sanskrit",
  ar: "arabic", arabic: "arabic",
  fr: "french", french: "french",
  ko: "korean", korean: "korean",
  zh: "chinese", chinese: "chinese", "mandarin chinese": "chinese",
  it: "italian", italian: "italian",
  pt: "portuguese", portuguese: "portuguese",
  hi: "hindi", hindi: "hindi",
  ru: "russian", russian: "russian",
  tr: "turkish", turkish: "turkish",
  nl: "dutch", dutch: "dutch",
  el: "greek", greek: "greek",
};

function getThemeSlug(lang) {
  return THEME_SLUGS[(lang || "ja").toLowerCase()] || "japanese";
}

function initSandbox() {
  const sampleSelect = document.getElementById("sandbox-sample-select");
  const inputEl = document.getElementById("sandbox-input");
  const analyzeBtn = document.getElementById("sandbox-analyze-btn");
  const statusEl = document.getElementById("sandbox-status");
  const articleEl = document.getElementById("sandbox-article");
  const shadowMount = document.getElementById("sandbox-shadow-mount");
  if (!inputEl || !analyzeBtn || !articleEl || !shadowMount) return;

  const shadowRoot = shadowMount.shadowRoot || shadowMount.attachShadow({ mode: "open" });
  shadowRoot.innerHTML = `
    <style>
      :host { display: block; margin-top: 14px; font-family: "DM Sans", -apple-system, BlinkMacSystemFont, sans-serif; }
      .card {
        position: relative;
        overflow: hidden;
        border-radius: 18px;
        padding: 20px;
        border: 1px solid rgba(116, 31, 56, 0.18);
        box-shadow: 0 12px 32px rgba(45, 31, 34, 0.12);
        background-color: #fffaf6;
        background-size: cover;
        background-position: center;
        color: #2d1f22;
      }
      .card[hidden] { display: none; }
      .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; }
      .phrase { font-weight: 700; font-size: 13.5px; color: #5b4349; }
      .badge { font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: #f9ece9; color: #741f38; border: 1px solid rgba(116, 31, 56, 0.16); }
      .tr { font-size: 24px; font-weight: 700; color: #741f38; margin-bottom: 6px; }
      .meta { margin: 0 0 6px; font-size: 13.5px; line-height: 1.45; }
      .meta strong { color: #741f38; margin-right: 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; }
      .example { margin: 8px 0 10px; font-size: 13px; background: rgba(255, 255, 255, 0.8); padding: 9px 11px; border-radius: 10px; }
      .explain { margin: 0 0 10px; font-size: 13px; background: rgba(255, 255, 255, 0.92); padding: 9px 11px; border-radius: 10px; }
      .explain[hidden] { display: none; }
      .actions { display: flex; gap: 8px; flex-wrap: wrap; }
      button { border-radius: 999px; padding: 7px 14px; font-size: 12.5px; font-weight: 600; cursor: pointer; border: 1px solid rgba(116, 31, 56, 0.25); background: #fff; color: #741f38; }
      button.primary { background: #741f38; color: #fff; border-color: #741f38; }
      button.saved { background: #4c6e52; color: #fff; border-color: #4c6e52; }
      button:disabled { opacity: 0.55; cursor: not-allowed; }
    </style>
    <div id="card" class="card" hidden>
      <div class="head">
        <span id="phrase" class="phrase"></span>
        <span id="source" class="badge">Cloud</span>
      </div>
      <div id="tr" class="tr"></div>
      <p class="meta"><strong>Why</strong><span id="why"></span></p>
      <p class="meta"><strong>Rule</strong><span id="rule"></span></p>
      <div id="example" class="example"></div>
      <div id="explain" class="explain" hidden></div>
      <div class="actions">
        <button id="speak" type="button">Speak</button>
        <button id="save" type="button">Save</button>
        <button id="explain-btn" type="button" class="primary">Explain more</button>
      </div>
    </div>
  `;

  const cardEl = shadowRoot.getElementById("card");
  let savedIds = new Set();

  const refreshSavedSet = async () => {
    const saved = await getSavedCards();
    savedIds = new Set(saved.map((c) => c.id));
  };

  const renderCard = async (card) => {
    await refreshSavedSet();
    const settings = await getSettings();
    const currentLang = settings.language || "ja";
    const theme = THEMES[currentLang] || THEMES.ja;
    const slug = getThemeSlug(currentLang);
    const id = makeCardId(card, currentLang);

    cardEl.hidden = false;
    cardEl.style.backgroundImage = `linear-gradient(155deg, rgba(255, 250, 246, 0.90) 0%, rgba(255, 250, 246, 0.82) 55%, rgba(255, 250, 246, 0.90) 100%), url("./assets/heritage/${slug}.jpg")`;

    shadowRoot.getElementById("phrase").textContent = `${card.phrase} · ${theme.name}`;
    shadowRoot.getElementById("source").textContent = card.source === "On-device" ? "On-device" : "Cloud";
    const trEl = shadowRoot.getElementById("tr");
    trEl.textContent = card.translation;
    trEl.lang = currentLang;
    trEl.dir = currentLang === "ar" ? "rtl" : "auto";
    shadowRoot.getElementById("why").textContent = card.why || "";
    shadowRoot.getElementById("rule").textContent = card.rule || "";
    shadowRoot.getElementById("example").textContent = card.exampleTranslation
      ? `${card.example} — ${card.exampleTranslation}`
      : card.example || "";

    const explainBox = shadowRoot.getElementById("explain");
    explainBox.hidden = true;
    explainBox.textContent = "";

    const speakBtn = shadowRoot.getElementById("speak");
    speakBtn.disabled = !canSpeakLanguage(currentLang);
    speakBtn.title = speakBtn.disabled ? `No browser voice installed for ${theme.name}` : "";
    speakBtn.onclick = () => speakText(card.translation, currentLang);

    const saveBtn = shadowRoot.getElementById("save");
    const updateSave = (isSaved) => {
      saveBtn.textContent = isSaved ? "Saved ✓" : "Save";
      saveBtn.classList.toggle("saved", isSaved);
    };
    updateSave(savedIds.has(id));
    saveBtn.onclick = async () => {
      if (savedIds.has(id)) {
        await removeSavedCard(id);
        savedIds.delete(id);
        updateSave(false);
      } else {
        await saveCard(
          {
            ...card,
            word: card.phrase,
            level: settings.level || "Beginner",
            sourceUrl: window.location.href,
          },
          currentLang
        );
        savedIds.add(id);
        updateSave(true);
      }
    };

    const explainBtn = shadowRoot.getElementById("explain-btn");
    explainBtn.disabled = false;
    explainBtn.textContent = "Explain more";
    explainBtn.onclick = async () => {
      explainBtn.disabled = true;
      explainBtn.textContent = "Explaining…";
      const res = await chrome.runtime.sendMessage({
        type: "EXPLAIN_CARD",
        card,
        settings,
      });
      if (res?.ok && res.text) {
        explainBox.textContent = res.text;
        explainBox.hidden = false;
        shadowRoot.getElementById("source").textContent = res.source === "On-device" ? "On-device" : "Cloud";
        explainBtn.textContent = "Explained";
      } else {
        explainBox.textContent = res?.error || "Could not load explanation.";
        explainBox.hidden = false;
        explainBtn.disabled = false;
        explainBtn.textContent = "Explain more";
      }
    };
  };

  const renderHighlightedArticle = (text, cards) => {
    articleEl.innerHTML = "";
    const matches = [];
    for (const card of cards) {
      const idx = text.toLowerCase().indexOf((card.phrase || "").toLowerCase());
      if (idx !== -1) matches.push({ idx, len: card.phrase.length, card });
    }
    matches.sort((a, b) => a.idx - b.idx);

    let cursor = 0;
    for (const m of matches) {
      if (m.idx < cursor) continue;
      if (m.idx > cursor) {
        articleEl.appendChild(document.createTextNode(text.slice(cursor, m.idx)));
      }
      const mark = document.createElement("mark");
      mark.className = "sandbox-mark";
      mark.tabIndex = 0;
      mark.textContent = text.slice(m.idx, m.idx + m.len);
      mark.addEventListener("mouseenter", () => renderCard(m.card));
      mark.addEventListener("click", () => renderCard(m.card));
      articleEl.appendChild(mark);
      cursor = m.idx + m.len;
    }
    if (cursor < text.length) {
      articleEl.appendChild(document.createTextNode(text.slice(cursor)));
    }
    if (matches.length > 0) {
      renderCard(matches[0].card);
    }
  };

  if (sampleSelect) {
    sampleSelect.addEventListener("change", () => {
      const sample = SAMPLE_ARTICLES[sampleSelect.value];
      if (sample) inputEl.value = sample.text;
    });
    inputEl.value = SAMPLE_ARTICLES.science.text;
  }

  analyzeBtn.addEventListener("click", async () => {
    const text = inputEl.value.trim();
    if (!text) return;
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = "Highlighting…";
    statusEl.textContent = "Running direct browser AI (Chrome Gemini Nano / Gemini 2.5 Flash)…";
    try {
      const settings = await getSettings();
      const res = await chrome.runtime.sendMessage({
        type: "GET_CARDS",
        text,
        settings,
      });
      if (res?.ok && Array.isArray(res.cards) && res.cards.length > 0) {
        statusEl.textContent = `Highlighted ${res.cards.length} ${THEMES[settings.language]?.name || ""} phrases (${res.cards[0].source || "AI"}). Hover or click any highlight below.`;
        renderHighlightedArticle(text, res.cards);
      } else {
        statusEl.textContent = res?.error || "No highlights returned.";
        articleEl.textContent = text;
      }
    } finally {
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = "Analyze & Highlight";
    }
  });
}

initSandbox();
