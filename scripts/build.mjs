import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const dist = resolve(root, "dist");

mkdirSync(resolve(dist, "options"), { recursive: true });
mkdirSync(resolve(dist, "popup"), { recursive: true });

// Read the service worker document shim and prepend it as a banner
const swShim = readFileSync(resolve(root, "scripts/sw-document-shim.js"), "utf8");

await Promise.all([
  build({
    entryPoints: [resolve(root, "src/background/index.js")],
    outfile: resolve(dist, "background.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "chrome120",
    banner: { js: swShim },
  }),
  build({
    entryPoints: [resolve(root, "src/content/index.js")],
    outfile: resolve(dist, "content.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "chrome120",
  }),
  build({
    entryPoints: [resolve(root, "src/popup/popup.js")],
    outfile: resolve(dist, "popup/popup.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "chrome120",
  }),
  build({
    entryPoints: [resolve(root, "src/options/options.js")],
    outfile: resolve(dist, "options/options.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "chrome120",
  }),
]);

cpSync(resolve(root, "manifest.json"), resolve(dist, "manifest.json"));
cpSync(resolve(root, "src/options/index.html"), resolve(dist, "options/index.html"));
cpSync(resolve(root, "src/options/options.css"), resolve(dist, "options/options.css"));
cpSync(resolve(root, "src/popup/index.html"), resolve(dist, "popup/index.html"));
cpSync(resolve(root, "src/popup/popup.css"), resolve(dist, "popup/popup.css"));

console.log("Built Nudge extension into dist/");
