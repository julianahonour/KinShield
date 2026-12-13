import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { navigate } from "./network";


test("public visitor can review both payment paths and inspect verifiable receipts", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await navigate(page, "/");
  await expect(page.getByRole("heading", { name: "Protect your loved ones before their money reaches a scammer." })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.getByRole("link", { name: "Try the walkthrough" }).click();
  await expect(page.getByText("Trusted review required", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Simulate approval" }).click();
  await expect(page.getByText("Approved. Waiting period active.")).toBeVisible();
  await page.getByRole("button", { name: "Simulate waiting and settlement" }).click();
  await expect(page.getByText("Payment settled in simulation")).toBeVisible();
  await page.getByLabel("Payment amount (SOL)", { exact: true }).fill("0.5");
  await page.getByLabel("Recipient", { exact: true }).selectOption("known");
  await expect(page.getByText("Within your routine policy", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Simulate settlement" }).click();
  await expect(page.getByText("Payment settled in simulation")).toBeVisible();
  await page.getByRole("link", { name: "Inspect proof" }).click();
  const denied = page.locator("details").filter({ has: page.locator("summary", { hasText: "Missing approval" }) });
  await denied.locator("summary").click();
  await expect(denied.getByText("Vault balance before")).toBeVisible();
  await expect(page.getByRole("link", { name: "Download validator receipts" })).toBeVisible();
  await page.getByRole("link", { name: "Open app", exact: false }).click();
  await expect(page.getByRole("heading", { name: "Connect a test wallet" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("asset inspector validates input and explains unavailable upstream data", async ({ page }) => {
  await navigate(page, "/assets");
  await page.getByLabel("Solana mint address").fill("USDC");
  await page.getByRole("button", { name: "Inspect mint", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "complete Solana mint address" })).toBeVisible();
  await page.route("**/api/market?mint=**", route => route.fulfill({
    status: 503, json: { error: "Market information is temporarily unavailable." },
  }));
  await page.getByRole("button", { name: "Inspect USDC" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "temporarily unavailable" })).toBeVisible();
});

test("responsive flow changes with scroll and stays stable for reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await navigate(page, "/");
  await page.evaluate(() => document.fonts.ready);
  const flow = page.getByTestId("payment-flow");
  const progress = () => flow.evaluate(el => el instanceof HTMLElement ? el.style.getPropertyValue("--payment-progress") : "");
  await expect.poll(progress).not.toBe("");
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({
      visible: document.documentElement.clientWidth, actual: document.documentElement.scrollWidth,
    }));
    expect(dimensions.actual).toBe(dimensions.visible);
    await flow.evaluate(el => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight * 0.91, behavior: "instant" }));
    await expect.poll(progress).toBe("0");
    const before = await flow.locator(".flow-fill").evaluate(el => getComputedStyle(el).transform);
    await flow.evaluate(el => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight * 0.32, behavior: "instant" }));
    await expect.poll(() => flow.locator(".flow-fill").evaluate(el => getComputedStyle(el).transform)).not.toBe(before);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  expect(await page.locator(".flow-fill").evaluate(el => getComputedStyle(el).transform)).toBe("none");
  expect(await page.locator(".hero-slip").evaluate(el => getComputedStyle(el).animationName)).toBe("none");
});

test("key signed-out surfaces pass the WCAG smoke checks", async ({ page }) => {
  for (const path of ["/", "/assets", "/app", "/review", "/security", "/evidence"]) {
    await navigate(page, path);
    const report = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(report.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) })), path).toEqual([]);
  }
});

test("large text persists and voice plays, stops and replays when a local voice is present", async ({ page }) => {
  await page.addInitScript(() => {
    const voice = { localService: true, lang: "en-US" };
    const audio = Object.assign(new EventTarget(), {
      played: 0, stopped: 0,
      getVoices: () => [voice],
      speak() { this.played++; },
      cancel() { this.stopped++; },
    });
    Object.defineProperty(window, "speechSynthesis", { value: audio, configurable: true });
    // This controls the browser API boundary. The test does not send any text to a voice service.
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class { constructor(readonly text: string) {} } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await navigate(page, "/");
  await page.getByRole("button", { name: "Large text" }).click();
  await expect(page.getByRole("button", { name: "Large text" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-text-size", "large");
  const sizes = await page.evaluate(() => [getComputedStyle(document.documentElement).fontSize, document.documentElement.scrollWidth, innerWidth]);
  expect(sizes).toEqual(["19px", 390, 390]);
  await page.getByRole("button", { name: "Listen to explanation" }).click();
  await page.getByRole("button", { name: "Stop playback" }).click();
  await page.getByRole("button", { name: "Replay explanation" }).click();
  await expect(page.getByRole("button", { name: "Stop playback" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (speechSynthesis as unknown as { played: number }).played)).toBe(2);
});

test("illustrative reference price switches the requirement at the USD threshold", async ({ page }) => {
  await navigate(page, "/");
  const showcase = page.getByRole("region", { name: "The amount stays the same. The rules can change." });
  await expect(showcase.getByText("Within the routine USD limit")).toBeVisible();
  const slider = showcase.getByRole("slider");
  await expect(slider).toBeEnabled();
  await slider.focus();
  await slider.press("End");
  await expect(showcase.getByText("Trusted review required", { exact: true })).toBeVisible();
  await expect(showcase.getByText("$250.00 reference value")).toBeVisible();
  await showcase.getByLabel("Routine limit (USD)").fill("250");
  await expect(showcase.getByText("Within the routine USD limit")).toBeVisible();
});

test("live HNT inspection shows exposure and holder evidence with sources", async ({ page }) => {
  test.skip(process.env.KINSHIELD_BROWSER_LIVE_MARKET !== "1", "Needs live CoinGecko Analyst access.");
  await navigate(page, "/assets");
  await page.getByRole("button", { name: "Inspect Helium" }).click();
  await expect(page.getByRole("heading", { name: /Helium Network Token/ })).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Amount to inspect").fill("100");
  await expect(page.getByText("reference market value.", { exact: false })).toBeVisible();
  await expect(page.getByText("This mint is for market inspection only.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Load holder and trade evidence" }).click();
  await expect(page.getByRole("heading", { name: "Share of supply by address" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("meter").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Latest sampled trades" })).toBeVisible();
});
