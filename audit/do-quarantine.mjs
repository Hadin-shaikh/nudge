import fs from "node:fs";
import path from "node:path";

const inv = JSON.parse(fs.readFileSync("audit/inventory.json", "utf8"));
const activeFiles = ["manifest.json", "package.json"];
function walk(d, out = []) {
  if (!fs.existsSync(d)) return out;
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|mjs|html|css)$/.test(p)) out.push(p);
  }
  return out;
}
walk("src/options", activeFiles);
walk("src/popup", activeFiles);
walk("src/content", activeFiles);
walk("src/background", activeFiles);
walk("src/shared", activeFiles);
walk("src/ai", activeFiles);
walk("scripts", activeFiles);
walk("tests", activeFiles);

const activeCode = activeFiles
  .filter((f) => !f.includes("generate-audit-report"))
  .map((f) => ({ f, c: fs.readFileSync(f, "utf8") }));

const assetsToQuarantine = [];
for (const item of inv.files) {
  const norm = item.path.split(path.sep).join("/");
  if (!norm.startsWith("src/assets/")) continue;
  const rel = norm.slice("src/assets/".length);
  const base = path.basename(norm);
  if (rel.startsWith("heritage/") || rel.startsWith("places/")) continue;
  const refs = activeCode.filter((x) => x.c.includes(rel) || x.c.includes(base));
  if (refs.length === 0) assetsToQuarantine.push(norm);
}

const extraFiles = [
  "src/dashboard/dashboard.html",
  "src/dashboard/dashboard.css",
  "src/dashboard/dashboard.js",
  "src/ai/mock.js",
  "src/ai/test-prompt.js",
  "audit-raw.json",
  "audit-report.md",
  "scripts/generate-audit-report.mjs",
];

let moved = 0;
for (const relPath of [...assetsToQuarantine, ...extraFiles]) {
  if (!fs.existsSync(relPath)) continue;
  const dest = path.join("_quarantine", relPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.renameSync(relPath, dest);
  moved++;
}

if (fs.existsSync("src/dashboard") && fs.readdirSync("src/dashboard").length === 0) {
  fs.rmdirSync("src/dashboard");
}

console.log(`Moved ${moved} files to _quarantine/ (assets: ${assetsToQuarantine.length})`);
