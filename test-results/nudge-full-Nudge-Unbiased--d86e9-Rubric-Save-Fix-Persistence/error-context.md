# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: nudge-full.spec.mjs >> Nudge Unbiased Full E2E Audit >> F. Practice Test Modes, Strict Accuracy Rubric, Save Fix & Persistence
- Location: tests\e2e\nudge-full.spec.mjs:231:3

# Error details

```
Error: expect(locator).not.toHaveText(expected) failed

Locator:  locator('#test-accuracy')
Expected: not "…"
Received: "…"
Timeout:  20000ms

Call log:
  - Expect "not toHaveText" locator('#test-accuracy') with timeout 20000ms
  - waiting for locator('#test-accuracy')
    43 × locator resolved to <strong id="test-accuracy" class="test-accuracy">…</strong>
       - unexpected value "…"

```

```yaml
- complementary:
  - strong: Nudge
  - navigation "Workspace sections":
    - button "Overview"
    - button "Practice test"
    - button "Saved words"
    - button "Blocked sites"
    - button "Preferences"
    - button "Account"
  - button "Run setup again"
  - separator "Resize sidebar"
- main:
  - text: JAPANESE · 日本語
  - heading "Practice test" [level=1]
  - paragraph: こんにちは — 日本語を、自然に。
  - text: Japanese · Beginner
  - button "Switch language"
  - status: Saved
  - heading "Writing & level test" [level=2]
  - paragraph: Write anything in your target language or answer an AI prompt at your level.
  - group "Practice mode":
    - button "Translate"
    - button "Free reply" [pressed]
  - button "Use saved word"
  - button "New prompt"
  - strong: 今日の夜ご飯は何を食べたいですか。
  - button "Show hint"
  - button "Translate prompt"
  - text: Your writing
  - textbox "Your writing":
    - /placeholder: Write a sentence or paragraph in your target language...
    - text: what did you have for dinner today, pizza or pasta?
  - button "Check my writing"
  - button "Clear"
  - paragraph: "AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/nudge-f80fa/models/gemini-3.5-flash-lite:generateContent: Failed to fetch (AI/error)"
```

# Test source

```ts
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
> 274 |     await expect(page.locator("#test-accuracy")).not.toHaveText("…", { timeout: 20_000 });
      |                                                      ^ Error: expect(locator).not.toHaveText(expected) failed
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
  290 |       });
  291 |     });
  292 |     recordLatency("evaluate_test_minor_errors", performance.now() - tEval2);
  293 |     expect(evalMinor.ok).toBe(true);
  294 |     expect(evalMinor.accuracy).toBeGreaterThanOrEqual(65);
  295 |     expect(evalMinor.accuracy).toBeLessThanOrEqual(88);
  296 |     expect(evalMinor.mistakes.length).toBeGreaterThanOrEqual(2);
  297 | 
  298 |     // Case 3: Correct answer -> >= 90%
  299 |     const tEval3 = performance.now();
  300 |     const evalGood = await page.evaluate(async () => {
  301 |       return chrome.runtime.sendMessage({
  302 |         type: "EVALUATE_TEST",
  303 |         promptText: "The cat is on the mat.",
  304 |         userAnswer: "Die Katze ist auf der Matte.",
  305 |         settings: { language: "de", level: "Beginner" },
  306 |         options: { mode: "translate" },
  307 |       });
  308 |     });
  309 |     recordLatency("evaluate_test_correct", performance.now() - tEval3);
  310 |     expect(evalGood.ok).toBe(true);
  311 |     expect(evalGood.accuracy).toBeGreaterThanOrEqual(90);
  312 | 
  313 |     // Save fix from UI mistake list & verify persistence in Saved words
  314 |     const saveFixBtn = page.locator(".save-fix-btn").first();
  315 |     if (await saveFixBtn.count()) {
  316 |       await saveFixBtn.click();
  317 |       await expect(saveFixBtn).toHaveText("Saved ✓");
  318 |       await page.reload();
  319 |       await page.locator('[data-tab="saved"]').click();
  320 |       await expect(page.locator("#saved-list")).not.toBeEmpty();
  321 |     }
  322 |   });
  323 | 
  324 |   test("G. Popup, Preferences & Account UI Render Health", async ({ extContext }) => {
  325 |     const { context, extensionId, diagnostics } = extContext;
  326 | 
  327 |     const popup = await context.newPage();
  328 |     await popup.goto(`chrome-extension://${extensionId}/popup/index.html`);
  329 |     await expect(popup.locator("#hero-tagline")).toContainText("A little");
  330 |     await expect(popup.locator("#status-title")).toBeVisible();
  331 |     await expect(popup.locator("#toggle-site-btn")).toBeVisible();
  332 |     await expect(popup.locator("#open-options-btn")).toBeVisible();
  333 | 
  334 |     const opt = await context.newPage();
  335 |     await opt.goto(`chrome-extension://${extensionId}/options/index.html`);
  336 |     await opt.evaluate(() => localStorage.setItem("nudge.onboarded", "yes"));
  337 |     await opt.reload();
  338 |     await opt.locator('[data-tab="account"]').click();
  339 |     await expect(opt.locator("#google-signin-btn")).toBeVisible();
  340 |     await expect(opt.locator("#auth-email")).toBeVisible();
  341 |     await expect(opt.locator("#auth-password")).toBeVisible();
  342 |     await expect(opt.locator("#email-signin-btn")).toBeVisible();
  343 |     await expect(opt.locator("#email-signup-btn")).toBeVisible();
  344 | 
  345 |     expect(diagnostics.consoleErrors).toEqual([]);
  346 |     expect(diagnostics.pageErrors).toEqual([]);
  347 |   });
  348 | });
  349 | 
```