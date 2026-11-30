import test from "node:test";
import assert from "node:assert/strict";
import {
  addKnownWord,
  DEFAULT_SETTINGS,
  getKnownWords,
  getPausedUntil,
  getSavedCards,
  localDateKey,
  makeCardId,
  normalizeDomain,
  removeKnownWord,
  saveCard,
  setPausedUntil,
} from "../src/shared/storage.js";
import { isEnglishText } from "../src/shared/languageDetect.js";
import { parseAndValidateCards, stripMarkdownFences } from "../src/ai/index.js";
import { makeCacheKey, sha256Hex } from "../src/background/index.js";
import {
  exportSavedCardsCsv,
  exportSavedCardsTsv,
  getExportFilename,
  sanitizeSpreadsheetCell,
} from "../src/shared/exportCards.js";

test("exportSavedCardsCsv and exportSavedCardsTsv escape formulas, quotes, tabs, newlines, and Unicode", () => {
  assert.equal(sanitizeSpreadsheetCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(sanitizeSpreadsheetCell("+1+1"), "'+1+1");
  assert.equal(sanitizeSpreadsheetCell("-cmd"), "'-cmd");
  assert.equal(sanitizeSpreadsheetCell("@import"), "'@import");

  const cards = [
    {
      phrase: 'say "hello",\nfriend',
      translation: "مرحبا",
      rule: "=HYPERLINK(\"http://evil\")",
      example: "Line1\tLine2",
      exampleTranslation: "س1",
      language: "ar",
    },
    {
      phrase: "morning",
      translation: "朝 · あさ",
      rule: "Noun",
      example: "Good morning",
      exampleTranslation: "おはようございます",
      language: "ja",
    },
    {
      phrase: "namaste",
      translation: "नमस्ते",
      rule: "Greeting",
      example: "",
      language: "hi",
    },
  ];

  const csv = exportSavedCardsCsv(cards);
  assert.equal(csv.startsWith("\uFEFF"), true);
  assert.equal(csv.includes('""hello""'), true);
  assert.equal(csv.includes("'=HYPERLINK("), true);
  assert.equal(csv.includes("مرحبا"), true);
  assert.equal(csv.includes("朝 · あさ"), true);
  assert.equal(csv.includes("नमस्ते"), true);

  const tsv = exportSavedCardsTsv(cards);
  const lines = tsv.split("\n");
  assert.equal(lines.length, 3);
  assert.equal(lines[0].split("\t").length, 3);
  assert.equal(lines[0].includes("'=HYPERLINK("), true);
  assert.equal(lines[1].includes("朝 · あさ"), true);
  assert.equal(lines[2].includes("नमस्ते"), true);
});

test("DEFAULT_SETTINGS gates scanning on explicit consent", () => {
  assert.equal(DEFAULT_SETTINGS.consentGranted, false);
  assert.equal(DEFAULT_SETTINGS.consentStatus, "unset");
});

test("localDateKey formats local calendar date as YYYY-MM-DD", () => {
  const lateLocal = new Date(2026, 10, 28, 23, 59, 59);
  assert.equal(localDateKey(lateLocal), "2026-11-28");
});

test("getPausedUntil returns 0 when expired and future timestamp when active", async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  const future = Date.now() + 60_000;
  await setPausedUntil(future);
  assert.equal(await getPausedUntil(future - 1000), future);
  assert.equal(await getPausedUntil(future + 1000), 0);
  await setPausedUntil(0);
  assert.equal(await getPausedUntil(), 0);
});

test("normalizeDomain strips protocol, www, port, path, and trailing dots", () => {
  assert.equal(normalizeDomain("https://www.Example.com./path?a=1#b"), "example.com");
  assert.equal(normalizeDomain("http://localhost:3000/test"), "localhost");
  assert.equal(normalizeDomain("  SUB.Domain.org:8080 "), "sub.domain.org");
  assert.equal(normalizeDomain("not a domain"), "");
  assert.equal(normalizeDomain(""), "");
  assert.equal(normalizeDomain(null), "");
});

test("isEnglishText distinguishes English from non-English and empty text", () => {
  assert.equal(
    isEnglishText("The quick brown fox jumps over the lazy dog and runs into the forest."),
    true
  );
  assert.equal(isEnglishText("これは日本語のテスト文章です。"), false);
  assert.equal(isEnglishText(""), false);
});

test("stripMarkdownFences unwraps fences and recovers truncated JSON arrays", () => {
  const fenced = '```json\n[{"phrase":"race"}]\n```';
  assert.equal(stripMarkdownFences(fenced), '[{"phrase":"race"}]');

  const truncated =
    '[{"phrase":"race","translation":"Rennen","why":"w","rule":"r","example":"e","exampleTranslation":"et"},{"phrase":"tr';
  const recovered = JSON.parse(stripMarkdownFences(truncated));
  assert.equal(recovered.length, 1);
  assert.equal(recovered[0].phrase, "race");
});

test("parseAndValidateCards filters short phrases, proper nouns, and unmatched text", () => {
  const cards = parseAndValidateCards(
    JSON.stringify([
      { phrase: "a", translation: "ein", why: "w", rule: "r", example: "e", exampleTranslation: "et" },
      { phrase: "Wiki", translation: "Wiki", why: "w", rule: "r", example: "e", exampleTranslation: "et" },
      { phrase: "missing", translation: "fehlt", why: "w", rule: "r", example: "e", exampleTranslation: "et" },
      { phrase: "race", translation: "Rennen", why: "w", rule: "r", example: "e", exampleTranslation: "et" },
    ]),
    "a Wikipedia race",
    "On-Device"
  );
  assert.deepEqual(
    cards.map((c) => c.phrase),
    ["race"]
  );
});

test("parseAndValidateCards throws when no valid cards match", () => {
  assert.throws(
    () => parseAndValidateCards("[]", "hello world", "On-Device"),
    /Validation failed/
  );
});

test("makeCacheKey hashes full text with SHA-256 and avoids raw text leakage", async () => {
  const prefix = "a".repeat(220);
  const text1 = `${prefix} ending one`;
  const text2 = `${prefix} ending two`;

  const key1 = await makeCacheKey(text1, { language: "ja", level: "Beginner", focus: "All", batchCount: 5 });
  const key2 = await makeCacheKey(text2, { language: "ja", level: "Beginner", focus: "All", batchCount: 5 });

  assert.match(key1, /^v6:ja:Beginner:All:5:[0-9a-f]{64}$/);
  assert.notEqual(key1, key2);
  assert.equal(key1.includes(prefix), false);
  assert.equal((await sha256Hex("hello")).length, 64);

  const keyWithKnown = await makeCacheKey(text1, {
    language: "ja",
    level: "Beginner",
    focus: "All",
    batchCount: 5,
    knownWords: ["hello"],
  });
  assert.notEqual(key1, keyWithKnown);
});

test("known words are stored per language and can be undone", async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  await addKnownWord("ja", "Morning");
  await addKnownWord("fr", "Morning");
  assert.deepEqual(await getKnownWords("ja"), ["morning"]);
  assert.deepEqual(await getKnownWords("fr"), ["morning"]);
  await removeKnownWord("ja", "morning");
  assert.deepEqual(await getKnownWords("ja"), []);
  assert.deepEqual(await getKnownWords("fr"), ["morning"]);
});

test("saveCard deduplicates by word.toLowerCase():language and stores full entry", async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  assert.equal(makeCardId({ phrase: "Morning" }, "tr"), "morning:tr");
  await saveCard(
    {
      phrase: "Morning",
      translation: "Sabah",
      level: "Advanced",
      why: "Time of day",
      rule: "Noun",
      example: "Günaydın!",
      exampleTranslation: "Good morning!",
      sourceUrl: "https://en.wikipedia.org/wiki/Test",
    },
    "tr"
  );
  await saveCard({ phrase: "morning", translation: "Sabah2" }, "tr");
  const saved = await getSavedCards();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, "morning:tr");
  assert.equal(saved[0].word, "Morning");
  assert.equal(saved[0].level, "Advanced");
  assert.equal(saved[0].sourceUrl, "https://en.wikipedia.org/wiki/Test");
});

test("getExportFilename formats 1, 2, or mix_n languages", () => {
  assert.equal(getExportFilename([{ language: "de" }, { language: "de" }], "csv"), "nudge_german.csv");
  assert.equal(
    getExportFilename([{ language: "de" }, { language: "ja" }], "csv"),
    "nudge_german_japanese.csv"
  );
  assert.equal(
    getExportFilename(
      [
        { language: "de" },
        { language: "ja" },
        { language: "fr" },
        { language: "es" },
        { language: "ar" },
      ],
      "tsv"
    ),
    "nudge_mix_5.tsv"
  );
});
