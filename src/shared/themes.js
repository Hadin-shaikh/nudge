/**
 * Language metadata and calm, minimal theme tokens for Nudge.
 * Each theme defines 4 CSS variables: --accent, --tint, --secondary, --pattern.
 */

const svgPattern = (svgInner) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">${svgInner}</svg>`
  )}")`;

export const THEMES = {
  ja: {
    id: "ja",
    name: "Japanese",
    nativeName: "日本語",
    vars: {
      "--accent": "#6B1A2B",
      "--tint": "#EFD6D0",
      "--secondary": "#541321",
      "--pattern": "none",
    },
  },
  de: {
    id: "de",
    name: "German",
    nativeName: "Deutsch",
    vars: {
      "--accent": "#355e4b",
      "--tint": "#eff5f2",
      "--secondary": "#557d6a",
      "--pattern": svgPattern(
        `<path d="M0 24H48M24 0V48" stroke="#355e4b" stroke-opacity="0.06" stroke-width="1"/><rect x="16" y="16" width="16" height="16" stroke="#355e4b" stroke-opacity="0.06" stroke-width="1"/>`
      ),
    },
  },
  es: {
    id: "es",
    name: "Spanish",
    nativeName: "Español",
    vars: {
      "--accent": "#9e3b33",
      "--tint": "#faf1f0",
      "--secondary": "#b85c54",
      "--pattern": svgPattern(
        `<path d="M24 6L42 24L24 42L6 24Z" stroke="#9e3b33" stroke-opacity="0.07" stroke-width="1"/>`
      ),
    },
  },
  sa: {
    id: "sa",
    name: "Sanskrit",
    nativeName: "संस्कृतम्",
    vars: {
      "--accent": "#7c6230",
      "--tint": "#f7f4ec",
      "--secondary": "#997d49",
      "--pattern": svgPattern(
        `<circle cx="24" cy="24" r="14" stroke="#7c6230" stroke-opacity="0.07" stroke-width="1"/><path d="M24 6V42M6 24H42" stroke="#7c6230" stroke-opacity="0.05" stroke-width="1"/>`
      ),
    },
  },
  ar: {
    id: "ar",
    name: "Arabic",
    nativeName: "العربية",
    vars: {
      "--accent": "#1f6361",
      "--tint": "#edf5f4",
      "--secondary": "#3e807e",
      "--pattern": svgPattern(
        `<rect x="12" y="12" width="24" height="24" stroke="#1f6361" stroke-opacity="0.06" stroke-width="1"/><rect x="12" y="12" width="24" height="24" transform="rotate(45 24 24)" stroke="#1f6361" stroke-opacity="0.06" stroke-width="1"/>`
      ),
    },
  },
  fr: {
    id: "fr",
    name: "French",
    nativeName: "Français",
    vars: {
      "--accent": "#2b4570",
      "--tint": "#eff2f8",
      "--secondary": "#4c6591",
      "--pattern": svgPattern(
        `<path d="M0 16H48M0 32H48" stroke="#2b4570" stroke-opacity="0.05" stroke-width="1"/><circle cx="24" cy="24" r="6" stroke="#2b4570" stroke-opacity="0.07" stroke-width="1"/>`
      ),
    },
  },
  ko: {
    id: "ko",
    name: "Korean",
    nativeName: "한국어",
    vars: {
      "--accent": "#3b6e6c",
      "--tint": "#eff6f5",
      "--secondary": "#5c8c8a",
      "--pattern": svgPattern(
        `<circle cx="24" cy="24" r="12" stroke="#3b6e6c" stroke-opacity="0.07" stroke-width="1"/><path d="M12 24A12 12 0 0 1 36 24" stroke="#3b6e6c" stroke-opacity="0.06" stroke-width="1"/>`
      ),
    },
  },
  zh: {
    id: "zh",
    name: "Mandarin Chinese",
    nativeName: "中文",
    vars: {
      "--accent": "#8c302c",
      "--tint": "#f9f0ef",
      "--secondary": "#a8524e",
      "--pattern": svgPattern(
        `<rect x="10" y="10" width="28" height="28" rx="3" stroke="#8c302c" stroke-opacity="0.06" stroke-width="1"/><path d="M18 18H30V30H18Z" stroke="#8c302c" stroke-opacity="0.05" stroke-width="1"/>`
      ),
    },
  },
  it: {
    id: "it",
    name: "Italian",
    nativeName: "Italiano",
    vars: {
      "--accent": "#4d6639",
      "--tint": "#f2f6ee",
      "--secondary": "#6c8557",
      "--pattern": svgPattern(
        `<path d="M12 36C12 22 36 22 36 36" stroke="#4d6639" stroke-opacity="0.07" stroke-width="1"/><path d="M12 12H36" stroke="#4d6639" stroke-opacity="0.05" stroke-width="1"/>`
      ),
    },
  },
  pt: {
    id: "pt",
    name: "Portuguese",
    nativeName: "Português",
    vars: {
      "--accent": "#275d8c",
      "--tint": "#eef4f9",
      "--secondary": "#4a7ca8",
      "--pattern": svgPattern(
        `<path d="M0 24Q12 16 24 24T48 24" stroke="#275d8c" stroke-opacity="0.07" stroke-width="1"/>`
      ),
    },
  },
  hi: {
    id: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    vars: {
      "--accent": "#1d6a73",
      "--tint": "#edf6f7",
      "--secondary": "#3e8991",
      "--pattern": svgPattern(
        `<polygon points="24,8 38,34 10,34" stroke="#1d6a73" stroke-opacity="0.06" stroke-width="1"/>`
      ),
    },
  },
  ru: {
    id: "ru",
    name: "Russian",
    nativeName: "Русский",
    vars: {
      "--accent": "#3e5469",
      "--tint": "#f0f3f6",
      "--secondary": "#5d7387",
      "--pattern": svgPattern(
        `<path d="M0 48L48 0M-12 12L12 -12M36 60L60 36" stroke="#3e5469" stroke-opacity="0.05" stroke-width="1"/>`
      ),
    },
  },
  tr: {
    id: "tr",
    name: "Turkish",
    nativeName: "Türkçe",
    vars: {
      "--accent": "#206a78",
      "--tint": "#edf5f7",
      "--secondary": "#438794",
      "--pattern": svgPattern(
        `<circle cx="24" cy="24" r="10" stroke="#206a78" stroke-opacity="0.07" stroke-width="1"/><circle cx="28" cy="24" r="8" stroke="#206a78" stroke-opacity="0.05" stroke-width="1"/>`
      ),
    },
  },
  nl: {
    id: "nl",
    name: "Dutch",
    nativeName: "Nederlands",
    vars: {
      "--accent": "#294d80",
      "--tint": "#eef3f9",
      "--secondary": "#4c6fa0",
      "--pattern": svgPattern(
        `<rect x="14" y="14" width="20" height="20" stroke="#294d80" stroke-opacity="0.06" stroke-width="1"/><circle cx="24" cy="24" r="3" stroke="#294d80" stroke-opacity="0.07" stroke-width="1"/>`
      ),
    },
  },
  el: {
    id: "el",
    name: "Greek",
    nativeName: "Ελληνικά",
    vars: {
      "--accent": "#1e5b88",
      "--tint": "#eef5fb",
      "--secondary": "#4a7fa8",
      "--pattern": svgPattern(
        `<circle cx="24" cy="24" r="10" stroke="#1e5b88" stroke-opacity="0.06" stroke-width="1"/><path d="M14 24h20" stroke="#1e5b88" stroke-opacity="0.06" stroke-width="1"/>`
      ),
    },
  },
};

export const LANGUAGES = Object.values(THEMES).map(({ id, name, nativeName }) => ({
  id,
  name,
  nativeName,
}));

export const LANGUAGE_PHOTOS = {
  ja: "places/japan.jpg",
  de: "places/germany.jpg",
  es: "places/spain.jpg",
  sa: "places/india.jpg",
  ar: "places/arabic.jpg",
  fr: "places/france.jpg",
  ko: "places/korea.jpg",
  zh: "places/china.jpg",
  it: "places/italy.jpg",
  pt: "places/portugal.jpg",
  hi: "places/india.jpg",
  ru: "places/russia.jpg",
  tr: "places/turkey.jpg",
  nl: "places/dutch.jpg",
  el: "places/greece.jpg",
};

export function applyTheme(languageId, target = document?.documentElement) {
  const theme = THEMES[languageId] || THEMES.ja;
  if (!target) return theme;
  for (const [key, value] of Object.entries(theme.vars)) {
    target.style.setProperty(key, value);
  }
  return theme;
}
