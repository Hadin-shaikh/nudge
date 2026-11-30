/**
 * Export saved Nudge cards to CSV (UTF-8 with BOM) or Anki TSV,
 * escaping delimiters, newlines, quotes, and spreadsheet formula prefixes.
 */

export function sanitizeSpreadsheetCell(raw) {
  const str = raw == null ? "" : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(raw) {
  const safe = sanitizeSpreadsheetCell(raw).replace(/"/g, '""');
  return `"${safe}"`;
}

function escapeTsvCell(raw) {
  return sanitizeSpreadsheetCell(raw)
    .replace(/\r?\n/g, " ")
    .replace(/\t/g, " ")
    .trim();
}

export function exportSavedCardsCsv(cards = []) {
  const header = ["Phrase", "Translation", "Note", "Example", "ExampleTranslation", "Language"];
  const rows = [header.map(escapeCsvCell).join(",")];
  for (const item of cards) {
    rows.push(
      [
        item.phrase || "",
        item.translation || "",
        item.rule || item.why || "",
        item.example || "",
        item.exampleTranslation || "",
        item.language || "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return `\uFEFF${rows.join("\r\n")}`;
}

export function exportSavedCardsTsv(cards = []) {
  const rows = [];
  for (const item of cards) {
    const front = escapeTsvCell(item.phrase || "");
    const note = escapeTsvCell(item.rule || item.why || "");
    const example = item.exampleTranslation
      ? `${item.example || ""} — ${item.exampleTranslation}`
      : item.example || "";
    const back = [escapeTsvCell(item.translation || ""), note, escapeTsvCell(example)]
      .filter(Boolean)
      .join(" | ");
    const tag = escapeTsvCell(item.language || "nudge");
    rows.push(`${front}\t${back}\t${tag}`);
  }
  return rows.join("\n");
}

const EXPORT_LANG_NAMES = {
  ja: "japanese",
  de: "german",
  es: "spanish",
  sa: "sanskrit",
  ar: "arabic",
  fr: "french",
  ko: "korean",
  zh: "chinese",
  it: "italian",
  pt: "portuguese",
  hi: "hindi",
  ru: "russian",
  tr: "turkish",
  nl: "dutch",
  el: "greek",
};

function normalizeExportLang(raw) {
  const key = String(raw || "").trim().toLowerCase();
  if (!key) return "";
  if (EXPORT_LANG_NAMES[key]) return EXPORT_LANG_NAMES[key];
  return key.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function getExportFilename(cards = [], ext = "csv") {
  const seen = [];
  for (const card of cards) {
    const slug = normalizeExportLang(card?.language);
    if (slug && !seen.includes(slug)) {
      seen.push(slug);
    }
  }
  const cleanExt = String(ext || "csv").replace(/^\.+/, "");
  if (seen.length === 0) return `nudge_saved.${cleanExt}`;
  if (seen.length === 1) return `nudge_${seen[0]}.${cleanExt}`;
  if (seen.length === 2) return `nudge_${seen[0]}_${seen[1]}.${cleanExt}`;
  return `nudge_mix_${seen.length}.${cleanExt}`;
}
