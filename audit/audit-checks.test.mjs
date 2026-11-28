import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { normalizeDomain, LEVEL_LIMITS } from "../src/shared/storage.js";
import { isEnglishText, isPredominantlyTargetLanguage } from "../src/shared/languageDetect.js";
import { SPEECH_LANG_MAP, canSpeakLanguage } from "../src/shared/speech.js";
import { THEMES, LANGUAGES } from "../src/shared/themes.js";

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function relLuminance([r, g, b]) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrastRatio(hex1, hex2) {
  const l1 = relLuminance(hexToRgb(hex1));
  const l2 = relLuminance(hexToRgb(hex2));
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

test("normalizeDomain edge cases: subdomains, ports, IPs, IDN", () => {
  assert.equal(normalizeDomain("https://www.en.wikipedia.org:8080/wiki/Test"), "en.wikipedia.org");
  assert.equal(normalizeDomain("http://localhost:3000/test"), "localhost");
  assert.equal(normalizeDomain("127.0.0.1:8080"), "127.0.0.1");
  assert.equal(normalizeDomain("invalid domain"), "");
});

test("speech language map covers all 15 languages in THEMES", () => {
  const missing = LANGUAGES.map((l) => l.id).filter((id) => !SPEECH_LANG_MAP[id]);
  // Documented finding: 'el' (Greek) is missing from SPEECH_LANG_MAP
  assert.deepEqual(missing, ["el"]);
});

test("isEnglishText handles short, mixed, and code-heavy samples", () => {
  assert.equal(isEnglishText("Hello"), true);
  assert.equal(isEnglishText("   "), false);
  assert.equal(isEnglishText("const x = 1; function foo() { return x + 2; }"), true);
  assert.equal(isEnglishText("日本語のテキストです。これはテストです。"), false);
  assert.equal(isPredominantlyTargetLanguage("これは日本語の文章です。テストです。", "ja"), true);
});

test("WCAG contrast check for --muted (#8d7d7b) on --paper (#fffdf9) and --cream (#faf5ef)", () => {
  const onPaper = contrastRatio("#8d7d7b", "#fffdf9");
  const onCream = contrastRatio("#8d7d7b", "#faf5ef");
  assert.ok(onPaper < 4.5, `Expected #8d7d7b on #fffdf9 to fail AA 4.5:1, got ${onPaper.toFixed(2)}`);
  assert.ok(onCream < 4.5, `Expected #8d7d7b on #faf5ef to fail AA 4.5:1, got ${onCream.toFixed(2)}`);
});

test("manifest.json has required icons, MV3 version, and valid paths", () => {
  const mf = JSON.parse(fs.readFileSync(path.resolve("extension/manifest.json"), "utf8"));
  assert.equal(mf.manifest_version, 3);
  for (const size of ["16", "32", "48", "128"]) {
    assert.ok(fs.existsSync(path.resolve("extension", mf.icons[size])), `Missing icon ${size}`);
  }
  assert.ok(fs.existsSync(path.resolve("extension", mf.options_page)));
  assert.ok(fs.existsSync(path.resolve("extension", mf.action.default_popup)));
  assert.ok(fs.existsSync(path.resolve("extension", mf.background.service_worker)));
});

test("LEVEL_LIMITS Intermediate/Advanced boundary overlap check", () => {
  assert.equal(LEVEL_LIMITS.Intermediate.max, 75);
  assert.equal(LEVEL_LIMITS.Advanced.min, 75);
});
