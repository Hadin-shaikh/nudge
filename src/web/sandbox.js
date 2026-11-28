import { THEMES } from "../shared/themes.js";
import { canSpeakLanguage, speakText } from "../shared/speech.js";
import { getSettings, getSavedCards, saveCard, removeSavedCard, makeCardId } from "../shared/storage.js";

const SAMPLE_ARTICLES = {
  tea: {
    title: "Morning Tea Rituals",
    text: "Every morning before the city wakes up, she boils fresh water and listens to the quiet kitchen. Taking five minutes to breathe deeply turns an ordinary routine into a calm habit that shapes the entire afternoon.",
  },
  florence: {
    title: "Walking Through Florence",
    text: "Across the stone bridge, street musicians tune their violins as warm sunlight hits the terracotta roofs. Travelers pause beside small bookshops to admire handwritten notebooks and old maps.",
  },
  science: {
    title: "How Curiosity Drives Discovery",
    text: "Breakthroughs rarely happen overnight; instead, researchers test small hypotheses, notice unexpected patterns, and refine their methods until a complex idea becomes crystal clear.",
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
  const cardEl = document.getElementById("sandbox-hover-card");
  if (!inputEl || !analyzeBtn || !articleEl || !cardEl) return;

  let savedIds = new Set();
  let currentLang = "ja";

  const refreshSavedSet = async () => {
    const saved = await getSavedCards();
    savedIds = new Set(saved.map((c) => c.id));
  };

  const renderCard = async (card) => {
    await refreshSavedSet();
    const settings = await getSettings();
    currentLang = settings.language || "ja";
    const theme = THEMES[currentLang] || THEMES.ja;
    const slug = getThemeSlug(currentLang);
    const id = makeCardId(card, currentLang);

    cardEl.hidden = false;
    cardEl.style.backgroundImage = `linear-gradient(155deg, rgba(255, 250, 246, 0.90) 0%, rgba(255, 250, 246, 0.82) 55%, rgba(255, 250, 246, 0.90) 100%), url("./assets/heritage/${slug}.jpg")`;
    cardEl.style.backgroundSize = "cover";
    cardEl.style.backgroundPosition = "center";

    const phraseEl = document.getElementById("sandbox-card-phrase");
    const badgeEl = document.getElementById("sandbox-card-source");
    const trEl = document.getElementById("sandbox-card-translation");
    const whyEl = document.getElementById("sandbox-card-why");
    const ruleEl = document.getElementById("sandbox-card-rule");
    const exEl = document.getElementById("sandbox-card-example");
    const explainBox = document.getElementById("sandbox-card-explain-box");
    const speakBtn = document.getElementById("sandbox-card-speak");
    const saveBtn = document.getElementById("sandbox-card-save");
    const explainBtn = document.getElementById("sandbox-card-explain");

    phraseEl.textContent = `${card.phrase} · ${theme.name}`;
    badgeEl.textContent = card.source === "On-device" ? "On-device" : "Cloud";
    trEl.textContent = card.translation;
    trEl.lang = currentLang;
    trEl.dir = currentLang === "ar" ? "rtl" : "auto";
    whyEl.textContent = card.why || "";
    ruleEl.textContent = card.rule || "";
    exEl.textContent = card.exampleTranslation
      ? `${card.example} — ${card.exampleTranslation}`
      : card.example || "";
    explainBox.hidden = true;
    explainBox.textContent = "";

    speakBtn.disabled = !canSpeakLanguage(currentLang);
    speakBtn.title = speakBtn.disabled ? `No browser voice installed for ${theme.name}` : "";
    speakBtn.onclick = () => speakText(card.translation, currentLang);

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
        badgeEl.textContent = res.source === "On-device" ? "On-device" : "Cloud";
        explainBtn.textContent = "Explained";
      } else {
        explainBox.textContent = res?.error || "Could not load explanation (requires live Gemini / App Check).";
        explainBox.hidden = false;
        explainBtn.disabled = false;
        explainBtn.textContent = "Explain more";
      }
    };
  };

  const renderHighlightedArticle = (text, cards) => {
    articleEl.innerHTML = "";
    let remaining = text;
    const matches = [];
    for (const card of cards) {
      const idx = remaining.toLowerCase().indexOf((card.phrase || "").toLowerCase());
      if (idx !== -1) {
        matches.push({ idx, len: card.phrase.length, card });
      }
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
    inputEl.value = SAMPLE_ARTICLES.tea.text;
  }

  analyzeBtn.addEventListener("click", async () => {
    const text = inputEl.value.trim();
    if (!text) return;
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = "Highlighting…";
    statusEl.textContent = "Running hybrid AI (Chrome Gemini Nano / Cloud Gemini)…";
    try {
      const settings = await getSettings();
      const res = await chrome.runtime.sendMessage({
        type: "GET_CARDS",
        text,
        settings,
      });
      if (res?.ok && Array.isArray(res.cards) && res.cards.length > 0) {
        statusEl.textContent = `Highlighted ${res.cards.length} ${THEMES[settings.language]?.name || ""} phrases (${res.cards[0].source || "AI"}). Hover any highlight below.`;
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
