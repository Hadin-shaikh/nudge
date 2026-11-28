import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = process.cwd();
const dist = resolve(root, "dist");
const isRelease = process.argv.includes("--release");

const excludeLocalSecretsPlugin = {
  name: "exclude-local-secrets",
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /(^|[\\/])local-secrets\.js$/ }, () => ({
      path: "local-secrets-stub",
      namespace: "nudge-release-stub",
    }));
    pluginBuild.onLoad({ filter: /.*/, namespace: "nudge-release-stub" }, () => ({
      contents: "export const APPCHECK_DEBUG_TOKEN = undefined;",
      loader: "js",
    }));
  },
};

const bgPlugins = isRelease ? [excludeLocalSecretsPlugin] : [];

mkdirSync(resolve(dist, "options"), { recursive: true });
mkdirSync(resolve(dist, "popup"), { recursive: true });

await Promise.all([
  build({
    entryPoints: [resolve(root, "src/background/index.js")],
    outfile: resolve(dist, "background.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "chrome120",
    plugins: bgPlugins,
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
    loader: { ".woff2": "file", ".woff": "file" },
    external: ["../assets/*"],
  }),
  build({
    entryPoints: [resolve(root, "src/options/options.js")],
    outfile: resolve(dist, "options/options.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "chrome120",
    loader: { ".woff2": "file", ".woff": "file" },
    external: ["../assets/*"],
  }),
  build({
    entryPoints: [resolve(root, "src/dashboard/dashboard.js")],
    outfile: resolve(dist, "dashboard.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "chrome120",
    loader: { ".woff2": "file", ".woff": "file" },
    external: ["/assets/*", "../assets/*", "assets/*"],
  }),
]);

cpSync(resolve(root, "manifest.json"), resolve(dist, "manifest.json"));
cpSync(resolve(root, "src/assets"), resolve(dist, "assets"), { recursive: true });
cpSync(resolve(root, "src/options/index.html"), resolve(dist, "options/index.html"));
cpSync(resolve(root, "src/popup/index.html"), resolve(dist, "popup/index.html"));
cpSync(resolve(root, "src/dashboard/dashboard.html"), resolve(dist, "dashboard.html"));

if (isRelease) {
  const secretsPath = resolve(root, "src/ai/local-secrets.js");
  if (existsSync(secretsPath)) {
    const secretsText = readFileSync(secretsPath, "utf8");
    const match = secretsText.match(/APPCHECK_DEBUG_TOKEN\s*=\s*["']([^"']+)["']/);
    const token = match?.[1];
    if (token) {
      const scanDir = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name);
          if (entry.isDirectory()) {
            scanDir(full);
          } else if (entry.name.endsWith(".js") && readFileSync(full, "utf8").includes(token)) {
            throw new Error(`Release build failed: debug token leaked into ${entry.name}`);
          }
        }
      };
      scanDir(dist);
    }
  }
}

console.log(isRelease ? "Built Nudge release extension into dist/" : "Built Nudge extension into dist/");
