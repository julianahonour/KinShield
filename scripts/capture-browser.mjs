import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const baseURL = process.env.KINSHIELD_WEB_URL ?? "http://127.0.0.1:3100";
const destination = resolve(process.env.KINSHIELD_CAPTURE_DIR ?? ".local/visual");
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const viewports = [1920, 1440, 1280, 1024, 768, 390, 375, 320];
const motion = [];
const adaptive = [];

mkdirSync(destination, { recursive: true });
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage();
  for (const width of viewports) {
    const height = width < 720 ? 844 : 900;
    await page.setViewportSize({ width, height });
    await page.goto(baseURL);
    await page.locator(".hero-slip").waitFor();
    await page.evaluate(() => document.fonts.ready);
    if ([1920, 1440, 1280, 768, 390, 320].includes(width)) {
      await page.screenshot({ path: resolve(destination, `landing-${width}.png`), animations: "disabled" });
    }
    const flow = page.locator(".payment-flow");
    const measure = async ratio => {
      await flow.evaluate((element, fraction) => {
        const target = element.getBoundingClientRect().top + window.scrollY - innerHeight * fraction;
        window.scrollTo({ top: target, behavior: "instant" });
      }, ratio);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      return flow.locator(".flow-fill").evaluate(element => getComputedStyle(element).transform);
    };
    const first = await measure(0.87);
    const second = await measure(0.32);
    motion.push({
      width, height, matrices: [first, second], moved: first !== second,
      noHorizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth),
    });
    if ([1440, 390].includes(width)) {
      await page.locator("#demo").scrollIntoViewIfNeeded();
      await page.screenshot({ path: resolve(destination, `walkthrough-${width}.png`), animations: "disabled" });
    }
    if ([1920, 1440, 1280, 768, 390].includes(width)) {
      const showcase = page.getByRole("region", { name: "The amount stays the same. The rules can change." });
      const slider = showcase.getByRole("slider");
      const fill = showcase.locator(".adaptive-fill");
      await showcase.scrollIntoViewIfNeeded();
      const initial = await fill.evaluate(el => getComputedStyle(el).transform);
      await slider.focus();
      await slider.press("End");
      await page.waitForFunction(() => {
        const el = document.querySelector(".adaptive-fill-review");
        return el && getComputedStyle(el).transform !== "none";
      });
      await page.waitForTimeout(340);
      const escalated = await fill.evaluate(el => getComputedStyle(el).transform);
      adaptive.push({ width, initial, escalated, moved: initial !== escalated });
      if ([1440, 768, 390].includes(width)) await showcase.screenshot({ path: resolve(destination, `adaptive-${width}.png`) });
    }
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(baseURL);
  const reducedMotion = {
    hero: await page.locator(".hero-slip").evaluate(el => getComputedStyle(el).animationName),
    paymentFlow: await page.locator(".flow-fill").evaluate(el => getComputedStyle(el).transform),
    adaptive: await page.locator(".adaptive-fill").evaluate(el => getComputedStyle(el).transitionDuration),
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(baseURL + "/evidence");
  await page.locator(".proof-records summary").first().click();
  await page.screenshot({ path: resolve(destination, "receipts-1440.png") });
  await page.goto(baseURL + "/assets");
  await page.getByRole("button", { name: "Inspect Helium" }).click();
  await page.getByRole("heading", { name: /Helium/ }).waitFor({ timeout: 18_000 });
  await page.screenshot({ path: resolve(destination, "asset-1440.png") });
  writeFileSync(resolve(destination, "browser-motion.json"), JSON.stringify({ baseURL, motion, adaptive, reducedMotion }, null, 2) + "\n");
  console.log(JSON.stringify({ widths: motion.map(x => x.width), moved: motion.every(x => x.moved),
    adaptiveMoved: adaptive.every(x => x.moved), noOverflow: motion.every(x => x.noHorizontalOverflow), reducedMotion }));

} finally { await browser.close(); }
