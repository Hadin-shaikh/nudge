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
