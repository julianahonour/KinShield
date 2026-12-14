import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { navigate } from "./network";


test("public visitor can review both payment paths and inspect verifiable receipts", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await navigate(page, "/");
  await expect(page.getByRole("heading", { name: "Protect your loved ones before their money reaches a scammer." })).toBeVisible();
  await expect(page.getByRole("banner").locator('img[src="/brand/mark.svg"]')).toBeVisible();
  await expect(page.locator('.portrait img[src="/media/family.webp"]')).toBeVisible();
  await expect(page.getByRole("link", { name: "See how a payment is reviewed" })).toHaveAttribute("href", "#protection");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const replay = page.getByRole("region", { name: "A payment Solana held for family review." });
  await expect(replay.getByText("Confirmed transaction", { exact: true })).toBeVisible();
  await replay.getByRole("button", { name: "Next receipt" }).click();
  await expect(replay.getByText("Recorded rejection", { exact: true })).toBeVisible();
  await replay.getByRole("button", { name: "Next receipt" }).click();
  await expect(replay.getByText("Trusted contact approves the payment")).toBeVisible();
  await replay.getByRole("button", { name: "Next receipt" }).click();
  await expect(replay.getByText("Payment blocked: waiting period not over")).toBeVisible();
  await replay.getByRole("button", { name: "Next receipt" }).click();
  await expect(replay.getByText("Approved payment successfully sent")).toBeVisible();
  await expect(replay.getByRole("link", { name: "View transaction" })).toHaveAttribute("href", /^https:\/\/explorer\.solana\.com\/tx\//);
  const evidence = page.getByRole("region", { name: "Protection you can verify." });
  await expect(evidence.getByText("Recorded transactions", { exact: true })).toBeVisible();
  await expect(evidence.getByRole("button", { name: "Pause evidence carousel" })).toBeHidden();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await evidence.getByRole("button", { name: "Pause evidence carousel" }).click();
  await expect(evidence.getByRole("button", { name: "Play evidence carousel" })).toBeVisible();
  await page.getByRole("link", { name: "Inspect proof" }).click();
  const denied = page.locator("details").filter({ has: page.locator("summary", { hasText: "Missing approval" }) });
  await denied.locator("summary").click();
  await expect(denied.getByText("Vault balance before")).toBeVisible();
  await expect(page.getByRole("link", { name: "Download validator receipts" })).toBeVisible();
  await page.getByRole("banner").getByRole("link", { name: "Open app", exact: false }).click();
  await expect(page.getByRole("heading", { name: "Connect a test wallet" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("asset inspector validates input and explains unavailable upstream data", async ({ page }) => {
  await navigate(page, "/assets");
  await page.getByLabel("Solana token address").fill("USDC");
  await page.getByRole("button", { name: "Check token", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "complete Solana token address" })).toBeVisible();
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
  const replay = page.getByTestId("proof-replay");
  const progress = () => replay.evaluate(el => el instanceof HTMLElement ? el.style.getPropertyValue("--replay-progress") : "");
  await expect.poll(progress).not.toBe("");
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 375, 360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({
      visible: document.documentElement.clientWidth, actual: document.documentElement.scrollWidth,
    }));
    expect(dimensions.actual).toBe(dimensions.visible);
    if (width > 740) {
      await replay.evaluate(el => window.scrollTo({ top: Math.floor(el.getBoundingClientRect().top + scrollY) - 1, behavior: "instant" }));
      await expect.poll(progress).toBe("0.0000");
      const before = await replay.locator(".execution-track span").evaluate(el => getComputedStyle(el).transform);
      await replay.evaluate(el => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + el.getBoundingClientRect().height * .32, behavior: "instant" }));
      await expect.poll(() => replay.locator(".execution-track span").evaluate(el => getComputedStyle(el).transform)).not.toBe(before);
    } else {
      await expect.poll(progress).toBe("");
    }
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(replay.locator(".execution-track")).toBeHidden();
  await expect.poll(() => replay.locator(".execution-paper").evaluate(el => getComputedStyle(el).animationName)).toBe("none");

});

test("key signed-out surfaces pass the WCAG smoke checks", async ({ page }) => {
  test.setTimeout(90_000);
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

test("payment check tests both sides of the USD threshold using a controlled price response", async ({ page }) => {
  await page.route("**/api/market", route => route.fulfill({
    json: { price: "250", availability: "fresh", source: "CoinGecko", link: "https://www.coingecko.com/en/coins/solana",
      updatedAt: 1797152778, fetchedAt: 1797152778000, volume: null, change24h: null },
  }));
  await navigate(page, "/");
  const assessment = page.getByRole("region", { name: "Check a payment." });
  await expect(assessment.getByText("Enter an amount and your spending limit")).toBeVisible();
  await assessment.getByLabel("Payment amount (SOL)").fill("1");
  await assessment.getByLabel("Your spending limit ($)").fill("249.99");
  await expect(assessment.getByText("Additional review required", { exact: true })).toBeVisible();
  await expect(assessment.getByText("$250.00 reference value")).toBeVisible();
  await assessment.getByLabel("Your spending limit ($)").fill("250");
  await expect(assessment.getByText("Within your spending limit")).toBeVisible();
  await expect(assessment.getByText("At your spending limit.")).toBeVisible();
  await assessment.getByText("Check additional payment conditions").click();
  await assessment.getByLabel("Is this your configured known recipient?").selectOption("new");
  await assessment.getByLabel("Optional SOL spending limit").fill("0.5");
  await expect(assessment.getByText(/unfamiliar recipient also needs a trusted contact/i)).toBeVisible();
  await expect(assessment.getByText("This amount also exceeds your entered SOL limit.")).toBeVisible();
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


test("interactive SOL chart shares fresh quotes with the payment check", async ({ page }) => {
  let price = "100";
  await page.route(/\/api\/market$/, route => route.fulfill({ json: {
    price, updatedAt: Math.floor(Date.now() / 1000) - 1, volume: "1670000000", change24h: "1.2",
    source: "CoinGecko", link: "https://www.coingecko.com/en/coins/solana", availability: "fresh",
  } }));
  const observedRanges: string[] = [];
  await page.route(/\/api\/market\?view=history&days=/, route => {
    observedRanges.push(new URL(route.request().url()).searchParams.get("days") ?? "");
    return route.fulfill({ json: {
      fetchedAt: Date.now(), link: "https://www.coingecko.com/en/coins/solana", points: [
        { time: Date.now() - 12_000_000, usd: "91" },
        { time: Date.now() - 6_000_000, usd: "96" },
        { time: Date.now() - 3_000_000, usd: "98" },
      ],
    } });
  });
  await navigate(page, "/");
  const chart = page.getByRole("figure", { name: "SOL price history" });
  await expect(chart.getByRole("img")).toBeVisible();
  await chart.getByRole("button", { name: "30 days" }).click();
  await expect.poll(() => observedRanges).toContain("30");
  const slider = chart.getByRole("slider");
  await slider.focus();
  await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuetext", /^\$91\.00 at/);
  await page.getByText("$1.67B", { exact: true }).click();
  await expect(page.getByText("$1,670,000,000.00", { exact: true })).toBeVisible();
  const calculator = page.getByRole("region", { name: "Check a payment." });
  await calculator.getByLabel("Payment amount (SOL)").fill("1");
  await calculator.getByLabel("Your spending limit ($)").fill("105");
  await expect(calculator.getByText("Within your spending limit")).toBeVisible();
  price = "110";
  await page.locator("#intelligence").getByRole("button", { name: "Refresh SOL quote" }).click();
  await expect(calculator.getByText("Additional review required", { exact: true })).toBeVisible();
});

test("payment checker distinguishes loading, stale prices and unavailable market information", async ({ page }) => {
  const observed = Math.floor(Date.now() / 1000) - 720;
  let release: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  let state: "stale" | "unavailable" = "stale";
  await page.route(/\/api\/market$/, async route => {
    await hold;
    return state === "stale"
      ? route.fulfill({ json: { source: "CoinGecko", link: "https://www.coingecko.com", availability: "stale", price: "90", updatedAt: observed } })
      : route.fulfill({ status: 503, json: { error: "Temporarily unavailable." } });
  });
  await navigate(page, "/");
  const calculator = page.getByRole("region", { name: "Check a payment." });
  await expect(calculator.getByRole("status")).toContainText("Fetching the current CoinGecko price");
  release!();
  await expect(calculator.getByRole("status")).toContainText("An updated assessment is needed");
  await calculator.getByLabel("Payment amount (SOL)").fill("1");
  await calculator.getByLabel("Your spending limit ($)").fill("50");
  await expect(calculator.getByRole("status")).not.toContainText("Additional review required");
  state = "unavailable";
  // A prior observed quote survives an upstream interruption as explicitly stale.
  await calculator.getByRole("button", { name: "Refresh SOL quote" }).click();
  await expect(calculator.getByRole("status")).toContainText("An updated assessment is needed");
  await navigate(page, "/");
  await expect(calculator.getByRole("status")).toContainText("Current market information is unavailable");
  await expect(calculator.getByRole("button", { name: "Refresh SOL quote" })).toBeEnabled();
});

test("evidence statistics have one textual count and keep the visual count separate", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await navigate(page, "/");
  const evidence = page.getByRole("region", { name: "Protection you can verify." });
  const counters = await evidence.locator(".evidence-count").evaluateAll(elements => elements.map(el => ({
    value: el.textContent?.trim(), displayed: el.querySelector("[data-count]")?.getAttribute("data-count"),
    hidden: el.querySelector("[data-count]")?.getAttribute("aria-hidden"),
  })));
  expect(counters).toHaveLength(2);
  for (const counter of counters) {
    expect(counter.value).toMatch(/^\d+$/);
    expect(counter.displayed).toBe(counter.value);
    expect(counter.hidden).toBe("true");
  }
});
