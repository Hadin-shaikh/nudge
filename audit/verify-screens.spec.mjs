import { test, expect } from "../tests/e2e/fixtures.mjs";

test("Exercise all screens and 15 languages with zero failed asset requests", async ({ extContext }) => {
  const { context, extensionId } = extContext;
  const failedRequests = [];
  const page = await context.newPage();
  page.on("requestfailed", (req) => {
    if (req.url().startsWith(`chrome-extension://${extensionId}`)) {
      failedRequests.push({ url: req.url(), reason: req.failure()?.errorText });
    }
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && res.url().startsWith(`chrome-extension://${extensionId}`)) {
      failedRequests.push({ url: res.url(), status: res.status() });
    }
  });

  await page.goto(`chrome-extension://${extensionId}/options/index.html`);
  await page.waitForLoadState("networkidle");

  // Enter workspace
  await page.locator("#get-started-btn").click();
  await expect(page.locator("#dashboard-shell")).toBeVisible();
  if (await page.locator("#consent-modal").isVisible()) {
    await page.locator("#consent-accept-btn").click();
    await expect(page.locator("#consent-modal")).toBeHidden();
  }

  // Switch through all 15 languages in Preferences and check Overview banner/preview
  await page.locator('.nav-btn[data-tab="settings"]').click();
  const langCount = await page.locator("#language-grid .lang-btn").count();
  expect(langCount).toBe(15);

  for (let i = 0; i < langCount; i++) {
    await page.locator('.nav-btn[data-tab="settings"]').click();
    await page.locator("#language-grid .lang-btn").nth(i).click();
    await page.locator('.nav-btn[data-tab="overview"]').click();
    await page.waitForTimeout(80);
  }

  // Visit remaining tabs
  for (const tab of ["test", "saved", "sites", "account"]) {
    await page.locator(`.nav-btn[data-tab="${tab}"]`).click();
    await page.waitForTimeout(60);
  }

  // Visit wizard
  await page.locator("#rerun-intro-btn").click();
  await page.locator("#explore-langs-hotspot").click();
  await expect(page.locator("#wizard-screen")).toBeVisible();

  // Visit popup
  const popup = await context.newPage();
  popup.on("requestfailed", (req) => {
    if (req.url().startsWith(`chrome-extension://${extensionId}`)) {
      failedRequests.push({ url: req.url(), reason: req.failure()?.errorText });
    }
  });
  popup.on("response", (res) => {
    if (res.status() >= 400 && res.url().startsWith(`chrome-extension://${extensionId}`)) {
      failedRequests.push({ url: res.url(), status: res.status() });
    }
  });
  await popup.goto(`chrome-extension://${extensionId}/popup/index.html`);
  await popup.waitForLoadState("networkidle");

  expect(failedRequests, `Failed asset requests: ${JSON.stringify(failedRequests)}`).toEqual([]);
});
