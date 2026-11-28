import { test, expect } from "./fixtures.mjs";
import fs from "node:fs";
import path from "node:path";

test.describe("Nudge Unbiased Full E2E Audit", () => {
  test("A. Service Worker, Manifest & Storage Health", async ({ extContext }) => {
    const { context, sw, extensionId, diagnostics } = extContext;
    expect(sw.url()).toContain(`chrome-extension://${extensionId}/`);

    const manifestRaw = fs.readFileSync(path.resolve(process.cwd(), "extension/manifest.json"), "utf8");
    const manifest = JSON.parse(manifestRaw);
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toContain("storage");
    expect(manifest.permissions).toContain("identity");

    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options/index.html`);
    const storageOk = await page.evaluate(async () => {
      await chrome.storage.sync.set({ nudge_e2e_probe: "ok" });
      const syncRes = await chrome.storage.sync.get("nudge_e2e_probe");
      await chrome.storage.sync.remove("nudge_e2e_probe");
      await chrome.storage.local.set({ nudge_e2e_local: 42 });
      const localRes = await chrome.storage.local.get("nudge_e2e_local");
      await chrome.storage.local.remove("nudge_e2e_local");
      return syncRes.nudge_e2e_probe === "ok" && localRes.nudge_e2e_local === 42;
    });
    expect(storageOk).toBe(true);
    expect(diagnostics.swErrors).toEqual([]);
  });

  test("B. Landing Page UI, Nav Routing, Quick-Select & Interactive Preview", async ({ extContext }) => {
    const { context, extensionId } = extContext;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options/index.html`);
    await page.evaluate(() => localStorage.removeItem("nudge.onboarded"));
    await page.reload();

    await expect(page.locator("#intro-screen")).toBeVisible();
    await expect(page.locator('[data-landing-nav="home"]')).toBeVisible();
    await expect(page.locator('[data-landing-nav="languages"]')).toBeVisible();
    await expect(page.locator('[data-landing-nav="features"]')).toBeVisible();
    await expect(page.locator('[data-landing-nav="about"]')).toBeVisible();
    await expect(page.locator("#the-nudge-way")).toBeVisible();
    await expect(page.locator("#nudge-way-heading")).toHaveText("Learn naturally, at your own pace.");

    // Get Started / Log In routes straight to Account tab
    await page.locator("#nav-login-btn").click();
    await expect(page.locator("#tab-account")).toBeVisible();
    await expect(page.locator("#auth-email")).toBeVisible();

    // Return to landing & test language picker + persistence
    await page.locator("#rerun-intro-btn").click();
    await expect(page.locator("#intro-screen")).toBeVisible();
    await page.locator("#explore-langs-hotspot").click();
    await expect(page.locator("#wizard-screen")).toBeVisible();
    await page.locator('#wizard-language-grid [data-value="fr"]').click();
    await expect(page.locator("#wizard-selected-lang")).toHaveText("French");
    await page.locator("#wizard-next").click();
    await expect(page.locator("#dashboard-shell")).toBeVisible();
    await expect(page.locator("#dash-active-pill")).toContainText("French");

    await page.reload();
    await expect(page.locator("#dash-active-pill")).toContainText("French");
  });

  test("C. Content Script Webpage Highlighting, Hover Card & Site Blocking", async ({ extContext, articleServer }) => {
    const { context, extensionId, recordLatency } = extContext;

    // Ensure Japanese Beginner is set and 127.0.0.1 is unblocked
    const optPage = await context.newPage();
    await optPage.goto(`chrome-extension://${extensionId}/options/index.html`);
    await optPage.evaluate(async () => {
      localStorage.setItem("nudge.onboarded", "yes");
      await chrome.storage.sync.set({
        nudge_settings: {
          language: "ja",
          level: "Beginner",
          focus: "All",
          highlightsPerPage: 5,
          maxPerDay: 200,
          blockedSites: [],
        },
      });
    });

    const page = await context.newPage();
    const t0 = performance.now();
    await page.goto(`${articleServer}/article.html`);

    const firstMark = page.locator('mark[data-nudge-mark="true"]').first();
    await expect(firstMark).toBeVisible({ timeout: 20_000 });
    recordLatency("page_highlight", performance.now() - t0);

    await firstMark.click();
    const cardState = await page.evaluate(() => {
      const host = document.getElementById("nudge-shadow-host");
      const card = host?.shadowRoot?.querySelector(".nudge-card.open");
      return {
        open: Boolean(card),
        text: card?.textContent || "",
      };
    });
    expect(cardState.open).toBe(true);
    expect(cardState.text).toContain("Save");
    expect(cardState.text).toContain("Explain more");
    expect(cardState.text).toContain("Not on this site");

    // Block this site via hover card link
    await page.evaluate(() => {
      const host = document.getElementById("nudge-shadow-host");
      const link = host?.shadowRoot?.querySelector(".nudge-link");
      link?.click();
    });
    await page.waitForTimeout(400);
    await page.reload();
    await page.waitForTimeout(1500);
    expect(await page.locator('mark[data-nudge-mark="true"]').count()).toBe(0);

    // Verify 127.0.0.1 appears in Blocked sites
    await optPage.reload();
    await optPage.locator('[data-tab="sites"]').click();
    await expect(optPage.locator("#blocked-list")).toContainText("127.0.0.1");
  });

  test("D. Text-Selection Translation Hover Card", async ({ extContext, articleServer }) => {
    const { context, extensionId, recordLatency } = extContext;

    const optPage = await context.newPage();
    await optPage.goto(`chrome-extension://${extensionId}/options/index.html`);
    await optPage.evaluate(async () => {
      localStorage.setItem("nudge.onboarded", "yes");
      await chrome.storage.sync.set({
        nudge_settings: {
          language: "de",
          level: "Beginner",
          focus: "All",
          highlightsPerPage: 5,
          maxPerDay: 200,
          blockedSites: [],
        },
      });
    });

    const page = await context.newPage();
    await page.goto(`${articleServer}/article.html`);
    await page.waitForTimeout(800);

    // Select a plain phrase in the first paragraph
    await page.evaluate(() => {
      const p = document.querySelector("article p");
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const node = walker.nextNode();
      const idx = node.nodeValue.indexOf("neighborhood cafes");
      if (idx >= 0) {
        const range = document.createRange();
        range.setStart(node, idx);
        range.setEnd(node, idx + "neighborhood cafes".length);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
      }
    });

    await page.waitForFunction(() => {
      const host = document.getElementById("nudge-shadow-host");
      const btn = host?.shadowRoot?.querySelector(".nudge-selection-btn");
      return Boolean(btn && !btn.hidden);
    });

    const t0 = performance.now();
    await page.evaluate(() => {
      const host = document.getElementById("nudge-shadow-host");
      host?.shadowRoot?.querySelector(".nudge-selection-btn")?.click();
    });

    await page.waitForFunction(() => {
      const host = document.getElementById("nudge-shadow-host");
      const tr = host?.shadowRoot?.querySelector(".nudge-card.open .nudge-translation");
      return Boolean(tr && tr.textContent && tr.textContent !== "Translating…");
    }, { timeout: 20_000 });
    recordLatency("selection_translate", performance.now() - t0);

    const translationText = await page.evaluate(() => {
      const host = document.getElementById("nudge-shadow-host");
      return host?.shadowRoot?.querySelector(".nudge-translation")?.textContent || "";
    });
    expect(translationText.length).toBeGreaterThan(0);
    expect(translationText).not.toContain("unavailable");
  });

  test("E. Difficulty Levels Differentiation (Beginner vs Advanced)", async ({ extContext }) => {
    const { context, extensionId, recordLatency } = extContext;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options/index.html`);

    const sampleText =
      "Every morning, travelers take into account the weather before they break the ice with local shopkeepers and make up their minds about where to eat.";

    const t0 = performance.now();
    const resBeg = await page.evaluate(async (text) => {
      return chrome.runtime.sendMessage({
        type: "GET_CARDS",
        text,
        settings: { language: "de", level: "Beginner", focus: "All", batchCount: 4 },
      });
    }, sampleText);
    recordLatency("get_cards_beginner", performance.now() - t0);

    const t1 = performance.now();
    const resAdv = await page.evaluate(async (text) => {
      return chrome.runtime.sendMessage({
        type: "GET_CARDS",
        text,
        settings: { language: "de", level: "Advanced", focus: "All", batchCount: 4 },
      });
    }, sampleText);
    recordLatency("get_cards_advanced", performance.now() - t1);

    expect(resBeg.ok, `Beginner error: ${resBeg?.error}`).toBe(true);
    expect(resAdv.ok, `Advanced error: ${resAdv?.error}`).toBe(true);
    expect(resBeg.cards.length).toBeGreaterThan(0);
    expect(resAdv.cards.length).toBeGreaterThan(0);

    const advPhrases = resAdv.cards.map((c) => c.phrase.toLowerCase());
    const begPhrases = resBeg.cards.map((c) => c.phrase.toLowerCase());
    // Advanced should not return the exact same basic single-word set as Beginner
    expect(JSON.stringify(advPhrases)).not.toBe(JSON.stringify(begPhrases));
  });

  test("F. Practice Test Modes, Strict Accuracy Rubric, Save Fix & Persistence", async ({ extContext }) => {
    const { context, extensionId, recordLatency } = extContext;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options/index.html`);

    // Reset saved cards & set German Beginner
    await page.evaluate(async () => {
      localStorage.setItem("nudge.onboarded", "yes");
      await chrome.storage.sync.set({
        nudge_settings: {
          language: "de",
          level: "Beginner",
          focus: "All",
          highlightsPerPage: 5,
          maxPerDay: 200,
          blockedSites: [],
        },
        nudge_saved_cards: [],
      });
    });
    await page.reload();
    await page.locator('[data-tab="test"]').click();

    // Auto-generated initial prompt
    await expect(page.locator("#test-prompt-box")).toBeVisible();
    await expect(page.locator("#test-prompt-text")).not.toHaveText("Generating prompt…", { timeout: 20_000 });

    // Use saved word with 0 saved words -> clear inline error, toggle resets
    await page.locator("#test-saved-chip").click();
    await expect(page.locator("#test-error")).toContainText("No saved words yet");
    await expect(page.locator("#test-saved-chip")).toHaveAttribute("aria-pressed", "false");

    // Switch to Free reply -> generates prompt with Translate prompt toggle
    const tPrompt0 = performance.now();
    await page.locator('[data-test-mode="reply"]').click();
    await expect(page.locator("#test-prompt-text")).not.toHaveText("Generating prompt…", { timeout: 20_000 });
    recordLatency("generate_test_prompt", performance.now() - tPrompt0);
    await expect(page.locator("#test-translate-prompt-toggle")).toBeVisible();

    // Case 1: Wrong language in Free reply -> <= 15%
    await page.locator("#test-answer-input").fill("what did you have for dinner today, pizza or pasta?");
    const tEval1 = performance.now();
    await page.locator("#test-check-btn").click();
    await expect(page.locator("#test-accuracy")).not.toHaveText("…", { timeout: 20_000 });
    recordLatency("evaluate_test_wrong_lang", performance.now() - tEval1);

    const acc1 = parseInt((await page.locator("#test-accuracy").textContent()) || "999", 10);
    expect(acc1).toBeLessThanOrEqual(15);
    await expect(page.locator("#test-mistakes-list")).toContainText(/English|German/i);

    // Case 2: Minor errors ("die katze ist auf mattte" for "The cat is on the mat.") -> 65-88%, not 38%
    const tEval2 = performance.now();
    const evalMinor = await page.evaluate(async () => {
      return chrome.runtime.sendMessage({
        type: "EVALUATE_TEST",
        promptText: "The cat is on the mat.",
        userAnswer: "die katze ist auf mattte",
        settings: { language: "de", level: "Beginner" },
        options: { mode: "translate" },
      });
    });
    recordLatency("evaluate_test_minor_errors", performance.now() - tEval2);
    expect(evalMinor.ok).toBe(true);
    expect(evalMinor.accuracy).toBeGreaterThanOrEqual(65);
    expect(evalMinor.accuracy).toBeLessThanOrEqual(88);
    expect(evalMinor.mistakes.length).toBeGreaterThanOrEqual(2);

    // Case 3: Correct answer -> >= 90%
    const tEval3 = performance.now();
    const evalGood = await page.evaluate(async () => {
      return chrome.runtime.sendMessage({
        type: "EVALUATE_TEST",
        promptText: "The cat is on the mat.",
        userAnswer: "Die Katze ist auf der Matte.",
        settings: { language: "de", level: "Beginner" },
        options: { mode: "translate" },
      });
    });
    recordLatency("evaluate_test_correct", performance.now() - tEval3);
    expect(evalGood.ok).toBe(true);
    expect(evalGood.accuracy).toBeGreaterThanOrEqual(90);

    // Save fix from UI mistake list & verify persistence in Saved words
    const saveFixBtn = page.locator(".save-fix-btn").first();
    if (await saveFixBtn.count()) {
      await saveFixBtn.click();
      await expect(saveFixBtn).toHaveText("Saved ✓");
      await page.reload();
      await page.locator('[data-tab="saved"]').click();
      await expect(page.locator("#saved-list")).not.toBeEmpty();
    }
  });

  test("G. Popup, Preferences & Account UI Render Health", async ({ extContext }) => {
    const { context, extensionId, diagnostics } = extContext;

    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup/index.html`);
    await expect(popup.locator("#hero-tagline")).toContainText("A little");
    await expect(popup.locator("#status-title")).toBeVisible();
    await expect(popup.locator("#toggle-site-btn")).toBeVisible();
    await expect(popup.locator("#open-options-btn")).toBeVisible();

    const opt = await context.newPage();
    await opt.goto(`chrome-extension://${extensionId}/options/index.html`);
    await opt.evaluate(() => localStorage.setItem("nudge.onboarded", "yes"));
    await opt.reload();
    await opt.locator('[data-tab="account"]').click();
    await expect(opt.locator("#google-signin-btn")).toBeVisible();
    await expect(opt.locator("#auth-email")).toBeVisible();
    await expect(opt.locator("#auth-password")).toBeVisible();
    await expect(opt.locator("#email-signin-btn")).toBeVisible();
    await expect(opt.locator("#email-signup-btn")).toBeVisible();

    expect(diagnostics.consoleErrors).toEqual([]);
    expect(diagnostics.pageErrors).toEqual([]);
  });
});
