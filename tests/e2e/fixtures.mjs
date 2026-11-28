import { test as base, chromium } from "@playwright/test";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const EXTENSION_PATH = path.resolve(process.cwd(), "extension");
const DIAG_LOG_PATH = path.resolve(process.cwd(), "tests/e2e/.diagnostics.jsonl");

const ARTICLE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Daily Reading Room — Language &amp; Culture</title>
  </head>
  <body>
    <main>
      <article>
        <h1>The Architecture of Quiet Cities</h1>
        <p>
          Every morning in Kyoto, commuters walk past wooden Machiya townhouses before the bakery opens.
          A small competition between neighborhood cafes keeps the espresso sharp and the pastries warm.
          Travelers often pause near the river to read a newspaper or write notes in a pocket notebook.
        </p>
        <p>
          Over time, people notice how small daily habits shape the rhythm of a street. Learning a language
          works in a similar way: brief moments of attention during ordinary reading build lasting familiarity
          with grammar, idioms, and natural phrasing.
        </p>
      </article>
    </main>
  </body>
</html>`;

export const test = base.extend({
  articleServer: [
    async ({}, use) => {
      const server = http.createServer((req, res) => {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(ARTICLE_HTML);
      });
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      const address = server.address();
      const baseUrl = `http://127.0.0.1:${address.port}`;
      await use(baseUrl);
      await new Promise((resolve) => server.close(resolve));
    },
    { scope: "worker" },
  ],

  extContext: async ({}, use, testInfo) => {
    const diagnostics = {
      testTitle: testInfo.title,
      repeatIndex: testInfo.repeatEachIndex,
      consoleErrors: [],
      pageErrors: [],
      networkErrors: [],
      swErrors: [],
      latencies: [],
    };

    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      headless: false,
      args: [
        "--headless=new",
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
      ],
    });

    let sw = context.serviceWorkers()[0];
    if (!sw) {
      sw = await context.waitForEvent("serviceworker", { timeout: 15_000 });
    }
    const extensionId = new URL(sw.url()).hostname;

    sw.on("console", (msg) => {
      if (msg.type() === "error") {
        diagnostics.swErrors.push(msg.text());
      }
    });

    const attachPageListeners = (page) => {
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          diagnostics.consoleErrors.push(`[${page.url()}] ${msg.text()}`);
        }
      });
      page.on("pageerror", (err) => {
        diagnostics.pageErrors.push(`[${page.url()}] ${err.message}`);
      });
      page.on("response", (res) => {
        if (res.status() >= 400) {
          diagnostics.networkErrors.push(`${res.status()} ${res.url()}`);
        }
      });
      page.on("requestfailed", (req) => {
        diagnostics.networkErrors.push(`FAILED ${req.url()} (${req.failure()?.errorText || "unknown"})`);
      });
    };

    for (const p of context.pages()) attachPageListeners(p);
    context.on("page", attachPageListeners);

    await use({
      context,
      sw,
      extensionId,
      diagnostics,
      recordLatency(feature, ms) {
        diagnostics.latencies.push({
          feature,
          ms: Math.round(ms),
          warning: ms > 4000 ? "LATENCY_WARNING" : null,
        });
      },
    });

    try {
      fs.mkdirSync(path.dirname(DIAG_LOG_PATH), { recursive: true });
      fs.appendFileSync(DIAG_LOG_PATH, JSON.stringify(diagnostics) + "\n", "utf8");
    } catch {
      // Ignore diagnostic log write failure
    }

    await context.close();
  },
});

export { expect } from "@playwright/test";
