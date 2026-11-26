/**
 * Web Speech API helper for Nudge.
 * Gracefully disables/hides Speak when speechSynthesis is unavailable
 * or when a language (e.g., Sanskrit) has no matching browser voice.
 */

export const SPEECH_LANG_MAP = {
  ja: "ja-JP",
  de: "de-DE",
  es: "es-ES",
  sa: "sa-IN",
  ar: "ar-SA",
  fr: "fr-FR",
  ko: "ko-KR",
  zh: "zh-CN",
  it: "it-IT",
  pt: "pt-PT",
  hi: "hi-IN",
  ru: "ru-RU",
  tr: "tr-TR",
  vi: "vi-VN",
  nl: "nl-NL",
};

export function canSpeakLanguage(languageId) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }

  const bcp47 = SPEECH_LANG_MAP[languageId];
  if (!bcp47) return false;

  const prefix = bcp47.split("-")[0].toLowerCase();
  const voices = window.speechSynthesis.getVoices?.() || [];

  // Chrome rarely ships a Sanskrit voice; require an explicit match for 'sa'.
  if (prefix === "sa") {
    return voices.some((v) => v.lang?.toLowerCase().startsWith("sa"));
  }

  if (voices.length === 0) {
    return true;
  }

  return voices.some((v) => v.lang?.toLowerCase().startsWith(prefix));
}

export function speakText(text, languageId, onEnd) {
  if (!text || !canSpeakLanguage(languageId)) return false;
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = SPEECH_LANG_MAP[languageId] || "en-US";
    if (typeof onEnd === "function") {
      utterance.onend = onEnd;
      utterance.onerror = onEnd;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    if (typeof onEnd === "function") onEnd();
    return false;
  }
}
