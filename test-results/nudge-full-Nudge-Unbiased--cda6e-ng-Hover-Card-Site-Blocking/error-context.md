# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: nudge-full.spec.mjs >> Nudge Unbiased Full E2E Audit >> C. Content Script Webpage Highlighting, Hover Card & Site Blocking
- Location: tests\e2e\nudge-full.spec.mjs:66:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('mark[data-nudge-mark="true"]').first()
Expected: visible
Timeout: 20000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" locator('mark[data-nudge-mark="true"]').first() with timeout 20000ms
  - waiting for locator('mark[data-nudge-mark="true"]').first()

```

```yaml
- main:
  - article:
    - heading "The Architecture of Quiet Cities" [level=1]
    - paragraph: Every morning in Kyoto, commuters walk past wooden Machiya townhouses before the bakery opens. A small competition between neighborhood cafes keeps the espresso sharp and the pastries warm. Travelers often pause near the river to read a newspaper or write notes in a pocket notebook.
    - paragraph: "Over time, people notice how small daily habits shape the rhythm of a street. Learning a language works in a similar way: brief moments of attention during ordinary reading build lasting familiarity with grammar, idioms, and natural phrasing."
```

# Test source

```ts
  1   | import { test, expect } from "./fixtures.mjs";
  2   | import fs from "node:fs";
  3   | import path from "node:path";
  4   | 
  5   | test.describe("Nudge Unbiased Full E2E Audit", () => {
  6   |   test("A. Service Worker, Manifest & Storage Health", async ({ extContext }) => {
  7   |     const { context, sw, extensionId, diagnostics } = extContext;
  8   |     expect(sw.url()).toContain(`chrome-extension://${extensionId}/`);
  9   | 
  10  |     const manifestRaw = fs.readFileSync(path.resolve(process.cwd(), "extension/manifest.json"), "utf8");
  11  |     const manifest = JSON.parse(manifestRaw);
  12  |     expect(manifest.manifest_version).toBe(3);
  13  |     expect(manifest.permissions).toContain("storage");
  14  |     expect(manifest.permissions).toContain("identity");
  15  | 
  16  |     const page = await context.newPage();
  17  |     await page.goto(`chrome-extension://${extensionId}/options/index.html`);
  18  |     const storageOk = await page.evaluate(async () => {
  19  |       await chrome.storage.sync.set({ nudge_e2e_probe: "ok" });
  20  |       const syncRes = await chrome.storage.sync.get("nudge_e2e_probe");
  21  |       await chrome.storage.sync.remove("nudge_e2e_probe");
  22  |       await chrome.storage.local.set({ nudge_e2e_local: 42 });
  23  |       const localRes = await chrome.storage.local.get("nudge_e2e_local");
  24  |       await chrome.storage.local.remove("nudge_e2e_local");
  25  |       return syncRes.nudge_e2e_probe === "ok" && localRes.nudge_e2e_local === 42;
  26  |     });
  27  |     expect(storageOk).toBe(true);
  28  |     expect(diagnostics.swErrors).toEqual([]);
  29  |   });
  30  | 
  31  |   test("B. Landing Page UI, Nav Routing, Quick-Select & Interactive Preview", async ({ extContext }) => {
  32  |     const { context, extensionId } = extContext;
  33  |     const page = await context.newPage();
  34  |     await page.goto(`chrome-extension://${extensionId}/options/index.html`);
  35  |     await page.evaluate(() => localStorage.removeItem("nudge.onboarded"));
  36  |     await page.reload();
  37  | 
  38  |     await expect(page.locator("#intro-screen")).toBeVisible();
  39  |     await expect(page.locator('[data-landing-nav="home"]')).toBeVisible();
  40  |     await expect(page.locator('[data-landing-nav="languages"]')).toBeVisible();
  41  |     await expect(page.locator('[data-landing-nav="features"]')).toBeVisible();
  42  |     await expect(page.locator('[data-landing-nav="about"]')).toBeVisible();
  43  |     await expect(page.locator("#the-nudge-way")).toBeVisible();
  44  |     await expect(page.locator("#nudge-way-heading")).toHaveText("Learn naturally, at your own pace.");
  45  | 
  46  |     // Get Started / Log In routes straight to Account tab
  47  |     await page.locator("#nav-login-btn").click();
  48  |     await expect(page.locator("#tab-account")).toBeVisible();
  49  |     await expect(page.locator("#auth-email")).toBeVisible();
  50  | 
  51  |     // Return to landing & test language picker + persistence
  52  |     await page.locator("#rerun-intro-btn").click();
  53  |     await expect(page.locator("#intro-screen")).toBeVisible();
  54  |     await page.locator("#explore-langs-hotspot").click();
  55  |     await expect(page.locator("#wizard-screen")).toBeVisible();
  56  |     await page.locator('#wizard-language-grid [data-value="fr"]').click();
  57  |     await expect(page.locator("#wizard-selected-lang")).toHaveText("French");
  58  |     await page.locator("#wizard-next").click();
  59  |     await expect(page.locator("#dashboard-shell")).toBeVisible();
  60  |     await expect(page.locator("#dash-active-pill")).toContainText("French");
  61  | 
  62  |     await page.reload();
  63  |     await expect(page.locator("#dash-active-pill")).toContainText("French");
  64  |   });
  65  | 
  66  |   test("C. Content Script Webpage Highlighting, Hover Card & Site Blocking", async ({ extContext, articleServer }) => {
  67  |     const { context, extensionId, recordLatency } = extContext;
  68  | 
  69  |     // Ensure Japanese Beginner is set and 127.0.0.1 is unblocked
  70  |     const optPage = await context.newPage();
  71  |     await optPage.goto(`chrome-extension://${extensionId}/options/index.html`);
  72  |     await optPage.evaluate(async () => {
  73  |       localStorage.setItem("nudge.onboarded", "yes");
  74  |       await chrome.storage.sync.set({
  75  |         nudge_settings: {
  76  |           language: "ja",
  77  |           level: "Beginner",
  78  |           focus: "All",
  79  |           highlightsPerPage: 5,
  80  |           maxPerDay: 200,
  81  |           blockedSites: [],
  82  |         },
  83  |       });
  84  |     });
  85  | 
  86  |     const page = await context.newPage();
  87  |     const t0 = performance.now();
  88  |     await page.goto(`${articleServer}/article.html`);
  89  | 
  90  |     const firstMark = page.locator('mark[data-nudge-mark="true"]').first();
> 91  |     await expect(firstMark).toBeVisible({ timeout: 20_000 });
      |                             ^ Error: expect(locator).toBeVisible() failed
  92  |     recordLatency("page_highlight", performance.now() - t0);
  93  | 
  94  |     await firstMark.click();
  95  |     const cardState = await page.evaluate(() => {
  96  |       const host = document.getElementById("nudge-shadow-host");
  97  |       const card = host?.shadowRoot?.querySelector(".nudge-card.open");
  98  |       return {
  99  |         open: Boolean(card),
  100 |         text: card?.textContent || "",
  101 |       };
  102 |     });
  103 |     expect(cardState.open).toBe(true);
  104 |     expect(cardState.text).toContain("Save");
  105 |     expect(cardState.text).toContain("Explain more");
  106 |     expect(cardState.text).toContain("Not on this site");
  107 | 
  108 |     // Block this site via hover card link
  109 |     await page.evaluate(() => {
  110 |       const host = document.getElementById("nudge-shadow-host");
  111 |       const link = host?.shadowRoot?.querySelector(".nudge-link");
  112 |       link?.click();
  113 |     });
  114 |     await page.waitForTimeout(400);
  115 |     await page.reload();
  116 |     await page.waitForTimeout(1500);
  117 |     expect(await page.locator('mark[data-nudge-mark="true"]').count()).toBe(0);
  118 | 
  119 |     // Verify 127.0.0.1 appears in Blocked sites
  120 |     await optPage.reload();
  121 |     await optPage.locator('[data-tab="sites"]').click();
  122 |     await expect(optPage.locator("#blocked-list")).toContainText("127.0.0.1");
  123 |   });
  124 | 
  125 |   test("D. Text-Selection Translation Hover Card", async ({ extContext, articleServer }) => {
  126 |     const { context, extensionId, recordLatency } = extContext;
  127 | 
  128 |     const optPage = await context.newPage();
  129 |     await optPage.goto(`chrome-extension://${extensionId}/options/index.html`);
  130 |     await optPage.evaluate(async () => {
  131 |       localStorage.setItem("nudge.onboarded", "yes");
  132 |       await chrome.storage.sync.set({
  133 |         nudge_settings: {
  134 |           language: "de",
  135 |           level: "Beginner",
  136 |           focus: "All",
  137 |           highlightsPerPage: 5,
  138 |           maxPerDay: 200,
  139 |           blockedSites: [],
  140 |         },
  141 |       });
  142 |     });
  143 | 
  144 |     const page = await context.newPage();
  145 |     await page.goto(`${articleServer}/article.html`);
  146 |     await page.waitForTimeout(800);
  147 | 
  148 |     // Select a plain phrase in the first paragraph
  149 |     await page.evaluate(() => {
  150 |       const p = document.querySelector("article p");
  151 |       const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  152 |       const node = walker.nextNode();
  153 |       const idx = node.nodeValue.indexOf("neighborhood cafes");
  154 |       if (idx >= 0) {
  155 |         const range = document.createRange();
  156 |         range.setStart(node, idx);
  157 |         range.setEnd(node, idx + "neighborhood cafes".length);
  158 |         const sel = window.getSelection();
  159 |         sel.removeAllRanges();
  160 |         sel.addRange(range);
  161 |         document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  162 |       }
  163 |     });
  164 | 
  165 |     await page.waitForFunction(() => {
  166 |       const host = document.getElementById("nudge-shadow-host");
  167 |       const btn = host?.shadowRoot?.querySelector(".nudge-selection-btn");
  168 |       return Boolean(btn && !btn.hidden);
  169 |     });
  170 | 
  171 |     const t0 = performance.now();
  172 |     await page.evaluate(() => {
  173 |       const host = document.getElementById("nudge-shadow-host");
  174 |       host?.shadowRoot?.querySelector(".nudge-selection-btn")?.click();
  175 |     });
  176 | 
  177 |     await page.waitForFunction(() => {
  178 |       const host = document.getElementById("nudge-shadow-host");
  179 |       const tr = host?.shadowRoot?.querySelector(".nudge-card.open .nudge-translation");
  180 |       return Boolean(tr && tr.textContent && tr.textContent !== "Translating…");
  181 |     }, { timeout: 20_000 });
  182 |     recordLatency("selection_translate", performance.now() - t0);
  183 | 
  184 |     const translationText = await page.evaluate(() => {
  185 |       const host = document.getElementById("nudge-shadow-host");
  186 |       return host?.shadowRoot?.querySelector(".nudge-translation")?.textContent || "";
  187 |     });
  188 |     expect(translationText.length).toBeGreaterThan(0);
  189 |     expect(translationText).not.toContain("unavailable");
  190 |   });
  191 | 
```