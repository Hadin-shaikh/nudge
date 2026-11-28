import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";

// 0. Check debug token in git history and current build
let token = "";
if (fs.existsSync("src/ai/local-secrets.js")) {
  const s = fs.readFileSync("src/ai/local-secrets.js", "utf8");
  const m = s.match(/APPCHECK_DEBUG_TOKEN\s*=\s*["']([^"']+)["']/);
  if (m) token = m[1];
}
console.log("local-secrets.js exists:", fs.existsSync("src/ai/local-secrets.js"), "token length:", token.length);
if (token) {
  const hist = execSync(`git log -S "${token}" --oneline`, { encoding: "utf8" }).trim();
  console.log("git log -S <token>:", hist || "(none — absent from all git history)");
  const extHas =
    fs.existsSync("extension/background.js") &&
    fs.readFileSync("extension/background.js", "utf8").includes(token);
  console.log("current extension/background.js contains token:", extHas);
}

// 1. Search src, scripts, tests, manifest.json, package.json for all assets & candidates
function walkFiles(dir, extRe, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) {
    if (["node_modules", ".git", "dist", "extension", "test-results", "audit", "_quarantine"].includes(f)) continue;
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walkFiles(p, extRe, out);
    else if (!extRe || extRe.test(p)) out.push(p);
  }
  return out;
}

const searchPool = [
  "manifest.json",
  "package.json",
  ...walkFiles("src", /\.(js|mjs|html|css|json)$/),
  ...walkFiles("scripts", /\.(js|mjs)$/),
  ...walkFiles("tests", /\.(js|mjs)$/),
];
const poolText = searchPool.map((f) => ({ f: f.split(path.sep).join("/"), c: fs.readFileSync(f, "utf8") }));

const checkList = [
  ...walkFiles("src/assets/illustrations").map((p) => p.split(path.sep).join("/")),
  ...walkFiles("src/assets/places").map((p) => p.split(path.sep).join("/")),
  "src/assets/logo.png",
  "src/assets/logo-hq.jpg",
  "src/assets/ref-12.webp",
  "src/assets/ref-14.webp",
  "src/assets/icon-16.png",
  "src/assets/icon-32.png",
  "src/assets/icon-48.png",
  "src/assets/icon-128.png",
  "icon-16.png",
  "icon-32.png",
  "icon-48.png",
  "icon-128.png",
];

console.log("\n=== Specific Asset Checks ===");
for (const p of checkList) {
  if (!fs.existsSync(p)) {
    console.log(p, "-> MISSING");
    continue;
  }
  const hash = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex").slice(0, 12);
  const rel = p.startsWith("src/assets/") ? p.slice("src/assets/".length) : p;
  const base = path.basename(p);
  const refs = poolText
    .filter((x) => {
      if (p.startsWith("src/assets/illustrations/")) {
        return x.c.includes("illustrations/") && (x.c.includes(base) || x.c.includes("LANGUAGE_PHOTOS"));
      }
      if (p.startsWith("src/assets/places/")) {
        return x.c.includes(rel) || (x.c.includes("places/") && x.c.includes(base));
      }
      return x.c.includes(rel) || x.c.includes(base);
    })
    .map((x) => x.f);
  console.log(`${p} | ${fs.statSync(p).size}B | ${hash} | refs: ${refs.join(", ") || "NONE"}`);
}
