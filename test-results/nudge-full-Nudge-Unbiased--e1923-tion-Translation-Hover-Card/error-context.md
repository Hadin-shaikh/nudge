# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: nudge-full.spec.mjs >> Nudge Unbiased Full E2E Audit >> D. Text-Selection Translation Hover Card
- Location: tests\e2e\nudge-full.spec.mjs:125:3

# Error details

```
Error: expect(received).not.toContain(expected) // indexOf

Expected substring: not "unavailable"
Received string:        "Translation unavailable"
```

# Test source

```ts
  89  | 
  90  |     const firstMark = page.locator('mark[data-nudge-mark="true"]').first();
  91  |     await expect(firstMark).toBeVisible({ timeout: 20_000 });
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
> 189 |     expect(translationText).not.toContain("unavailable");
      |                                 ^ Error: expect(received).not.toContain(expected) // indexOf
  190 |   });
  191 | 
  192 |   test("E. Difficulty Levels Differentiation (Beginner vs Advanced)", async ({ extContext }) => {
  193 |     const { context, extensionId, recordLatency } = extContext;
  194 |     const page = await context.newPage();
  195 |     await page.goto(`chrome-extension://${extensionId}/options/index.html`);
  196 | 
  197 |     const sampleText =
  198 |       "Every morning, travelers take into account the weather before they break the ice with local shopkeepers and make up their minds about where to eat.";
  199 | 
  200 |     const t0 = performance.now();
  201 |     const resBeg = await page.evaluate(async (text) => {
  202 |       return chrome.runtime.sendMessage({
  203 |         type: "GET_CARDS",
  204 |         text,
  205 |         settings: { language: "de", level: "Beginner", focus: "All", batchCount: 4 },
  206 |       });
  207 |     }, sampleText);
  208 |     recordLatency("get_cards_beginner", performance.now() - t0);
  209 | 
  210 |     const t1 = performance.now();
  211 |     const resAdv = await page.evaluate(async (text) => {
  212 |       return chrome.runtime.sendMessage({
  213 |         type: "GET_CARDS",
  214 |         text,
  215 |         settings: { language: "de", level: "Advanced", focus: "All", batchCount: 4 },
  216 |       });
  217 |     }, sampleText);
  218 |     recordLatency("get_cards_advanced", performance.now() - t1);
  219 | 
  220 |     expect(resBeg.ok, `Beginner error: ${resBeg?.error}`).toBe(true);
  221 |     expect(resAdv.ok, `Advanced error: ${resAdv?.error}`).toBe(true);
  222 |     expect(resBeg.cards.length).toBeGreaterThan(0);
  223 |     expect(resAdv.cards.length).toBeGreaterThan(0);
  224 | 
  225 |     const advPhrases = resAdv.cards.map((c) => c.phrase.toLowerCase());
  226 |     const begPhrases = resBeg.cards.map((c) => c.phrase.toLowerCase());
  227 |     // Advanced should not return the exact same basic single-word set as Beginner
  228 |     expect(JSON.stringify(advPhrases)).not.toBe(JSON.stringify(begPhrases));
  229 |   });
  230 | 
  231 |   test("F. Practice Test Modes, Strict Accuracy Rubric, Save Fix & Persistence", async ({ extContext }) => {
  232 |     const { context, extensionId, recordLatency } = extContext;
  233 |     const page = await context.newPage();
  234 |     await page.goto(`chrome-extension://${extensionId}/options/index.html`);
  235 | 
  236 |     // Reset saved cards & set German Beginner
  237 |     await page.evaluate(async () => {
  238 |       localStorage.setItem("nudge.onboarded", "yes");
  239 |       await chrome.storage.sync.set({
  240 |         nudge_settings: {
  241 |           language: "de",
  242 |           level: "Beginner",
  243 |           focus: "All",
  244 |           highlightsPerPage: 5,
  245 |           maxPerDay: 200,
  246 |           blockedSites: [],
  247 |         },
  248 |         nudge_saved_cards: [],
  249 |       });
  250 |     });
  251 |     await page.reload();
  252 |     await page.locator('[data-tab="test"]').click();
  253 | 
  254 |     // Auto-generated initial prompt
  255 |     await expect(page.locator("#test-prompt-box")).toBeVisible();
  256 |     await expect(page.locator("#test-prompt-text")).not.toHaveText("Generating prompt…", { timeout: 20_000 });
  257 | 
  258 |     // Use saved word with 0 saved words -> clear inline error, toggle resets
  259 |     await page.locator("#test-saved-chip").click();
  260 |     await expect(page.locator("#test-error")).toContainText("No saved words yet");
  261 |     await expect(page.locator("#test-saved-chip")).toHaveAttribute("aria-pressed", "false");
  262 | 
  263 |     // Switch to Free reply -> generates prompt with Translate prompt toggle
  264 |     const tPrompt0 = performance.now();
  265 |     await page.locator('[data-test-mode="reply"]').click();
  266 |     await expect(page.locator("#test-prompt-text")).not.toHaveText("Generating prompt…", { timeout: 20_000 });
  267 |     recordLatency("generate_test_prompt", performance.now() - tPrompt0);
  268 |     await expect(page.locator("#test-translate-prompt-toggle")).toBeVisible();
  269 | 
  270 |     // Case 1: Wrong language in Free reply -> <= 15%
  271 |     await page.locator("#test-answer-input").fill("what did you have for dinner today, pizza or pasta?");
  272 |     const tEval1 = performance.now();
  273 |     await page.locator("#test-check-btn").click();
  274 |     await expect(page.locator("#test-accuracy")).not.toHaveText("…", { timeout: 20_000 });
  275 |     recordLatency("evaluate_test_wrong_lang", performance.now() - tEval1);
  276 | 
  277 |     const acc1 = parseInt((await page.locator("#test-accuracy").textContent()) || "999", 10);
  278 |     expect(acc1).toBeLessThanOrEqual(15);
  279 |     await expect(page.locator("#test-mistakes-list")).toContainText(/English|German/i);
  280 | 
  281 |     // Case 2: Minor errors ("die katze ist auf mattte" for "The cat is on the mat.") -> 65-88%, not 38%
  282 |     const tEval2 = performance.now();
  283 |     const evalMinor = await page.evaluate(async () => {
  284 |       return chrome.runtime.sendMessage({
  285 |         type: "EVALUATE_TEST",
  286 |         promptText: "The cat is on the mat.",
  287 |         userAnswer: "die katze ist auf mattte",
  288 |         settings: { language: "de", level: "Beginner" },
  289 |         options: { mode: "translate" },
```