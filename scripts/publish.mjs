import fs from "node:fs";
import path from "node:path";

const manifest = JSON.parse(fs.readFileSync("dist/manifest.json", "utf8"));
const worker = manifest.background?.service_worker;

if (!worker) throw new Error("No background.service_worker in dist/manifest.json");
const file = path.join("dist", worker);
if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
  throw new Error(`Service worker missing or empty: ${file}`);
}

fs.cpSync("dist", "extension", { recursive: true, force: true });
console.log("Ready. Now reload the extension in Chrome.");
