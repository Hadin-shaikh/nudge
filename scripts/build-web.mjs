import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const webDir = resolve(root, "web");

const excludeLocalSecretsPlugin = {
  name: "exclude-local-secrets",
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /(^|[\\/])local-secrets\.js$/ }, () => ({
      path: "local-secrets-stub",
      namespace: "nudge-web-stub",
    }));
    pluginBuild.onLoad({ filter: /.*/, namespace: "nudge-web-stub" }, () => ({
      contents: "export const APPCHECK_DEBUG_TOKEN = undefined;",
      loader: "js",
    }));
  },
};

mkdirSync(resolve(webDir, "assets"), { recursive: true });
cpSync(resolve(root, "extension/assets"), resolve(webDir, "assets"), {
  recursive: true,
  force: true,
});

await build({
  entryPoints: [resolve(root, "src/web/entry.js")],
  outfile: resolve(webDir, "app.js"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "chrome120",
  loader: { ".woff2": "file", ".woff": "file" },
  external: ["../assets/*"],
  plugins: [excludeLocalSecretsPlugin],
});

// Transform src/options/index.html into web/index.html cleanly without modifying src/options or extension/
let html = readFileSync(resolve(root, "src/options/index.html"), "utf8");
html = html
  .replace('href="../assets/icon-32.png"', 'href="./assets/icon-32.png"')
  .replace('href="./options.css"', 'href="./app.css"')
  .replaceAll('../assets/', './assets/')
  .replace(
    '<script type="module" src="./options.js"></script>',
    '<script src="./chrome-shim.js"></script>\n    <script type="module" src="./app.js"></script>'
  )
  .replace(
    '<button type="button" class="nav-btn" data-tab="test">',
    `<button type="button" class="nav-btn" data-tab="sandbox">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
            <span>Reading Sandbox</span>
          </button>
          <button type="button" class="nav-btn" data-tab="test">`
  )
  .replace(
    '<!-- Tab: Practice Test -->',
    `<!-- Tab: Reading Sandbox (Web Demo) -->
        <section id="tab-sandbox" class="tab-panel" hidden>
          <section class="panel-card">
            <div class="panel-head">
              <h2 class="panel-title">Try Live Highlights</h2>
              <p class="panel-desc">Choose a sample English paragraph (Science, Travel, Tech) or paste your own text, then hover highlights to test Nudge's Shadow DOM hover card, heritage artwork, Speak, Save, and Explain more.</p>
            </div>
            <div class="limits-row" style="margin-bottom: 12px;">
              <label class="limit-field">
                <span class="field-label">Sample paragraph</span>
                <select id="sandbox-sample-select" class="text-input">
                  <option value="science">Science — How Curiosity Drives Discovery</option>
                  <option value="travel">Travel — Walking Through Florence</option>
                  <option value="tech">Tech — Calm Interfaces in a Noisy World</option>
                </select>
              </label>
              <button id="sandbox-analyze-btn" type="button" class="cta-btn compact">Analyze &amp; Highlight</button>
            </div>
            <textarea id="sandbox-input" class="text-input test-textarea" rows="4" placeholder="Paste any English paragraph here..."></textarea>
            <p id="sandbox-status" class="empty-text" style="margin: 10px 0;"></p>
            <div id="sandbox-article" class="sandbox-article"></div>
            <div id="sandbox-shadow-mount"></div>
          </section>
        </section>

        <!-- Tab: Practice Test -->`
  );

// Add minimal sandbox highlight & card styles to web/app.css
const appCssPath = resolve(webDir, "app.css");
const existingCss = readFileSync(appCssPath, "utf8");
writeFileSync(
  appCssPath,
  `${existingCss}
.sandbox-article {
  margin-top: 12px;
  padding: 18px 20px;
  background: var(--cream);
  border: 1px solid var(--line);
  border-radius: 16px;
  line-height: 1.75;
  font-size: 15.5px;
}
.sandbox-mark {
  background: var(--blush);
  color: var(--wine);
  padding: 1px 5px;
  border-radius: 6px;
  border-bottom: 2px solid var(--wine);
  cursor: pointer;
}
.sandbox-hover-card {
  margin-top: 16px;
  padding: 20px;
  border-radius: 18px;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-card);
}
`,
  "utf8"
);

writeFileSync(resolve(webDir, "index.html"), html, "utf8");
console.log("Built Nudge web demo into web/");
