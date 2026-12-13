import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const baseURL = process.env.KINSHIELD_WEB_URL ?? "http://127.0.0.1:3100";
const destination = resolve(process.env.KINSHIELD_CAPTURE_DIR ?? ".local/visual");
const widths = [1920, 1440, 1280, 1024, 768, 390, 375, 360, 320];
const routes = ["/app", "/review", "/assets", "/evidence", "/security"];
const measurements = [];

mkdirSync(destination, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
try {
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  const diagnostics = process.env.KINSHIELD_RECORD_MOTION === "1"
    ? await browser.newContext({ recordVideo: { dir: destination, size: { width: 1440, height: 900 } }, viewport: { width: 1440, height: 900 } })
    : null;

  async function render(page, path) {
    await page.goto(new URL(path, baseURL).href, { waitUntil: "domcontentloaded" });
    await page.locator("h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
  }

  const overflow = page => page.evaluate(() => document.documentElement.scrollWidth !== innerWidth);
  const frames = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const replayState = page => page.getByTestId("proof-replay").evaluate(node => ({
    title: node.querySelector("h3")?.textContent,
    matrix: getComputedStyle(node.querySelector(".execution-track span")).transform,
    pinnedTop: Math.round(node.firstElementChild.getBoundingClientRect().top),
  }));
  async function screenshot(page, name) {
    await page.screenshot({ path: resolve(destination, name + ".png"), animations: "disabled" });
  }

  for (const width of widths) {
    const height = width <= 740 ? 844 : 900;
    await page.setViewportSize({ width, height });
    await render(page, "/");
    const landingOverflow = await overflow(page);
    await screenshot(page, "landing-" + width);
    if (width === 1440 || width === 390) {
      await page.screenshot({ path: resolve(destination, `full-${width}.png`), fullPage: true, animations: "disabled" });
    }
    const replay = page.getByTestId("proof-replay");
    await replay.getByRole("button", { name: "Next receipt" }).waitFor();
    if (width > 740) await page.waitForFunction(() => Boolean(document.querySelector("[data-testid=proof-replay]").style.getPropertyValue("--replay-progress")));
    const states = [];
    if (width > 740) {
      for (const fraction of [0, .4, .8]) {
        await replay.evaluate((node, fraction) => {
          const rect = node.getBoundingClientRect();
          window.scrollTo({ top: scrollY + rect.top + (rect.height - node.firstElementChild.clientHeight) * fraction, behavior: "instant" });
        }, fraction);
        const stage = Math.round(fraction * 5) + 1;
        await replay.getByText(stage + " of 6", { exact: true }).waitFor();
        await frames(page);
        states.push(await replayState(page));
        if (width === 1440) await screenshot(page, "replay-1440-" + fraction);
      }
    } else {
      await replay.getByRole("button", { name: "Next receipt" }).click();
      states.push(await replayState(page));
      if (width === 390) await screenshot(page, "replay-390");
    }
    if (width === 1440 || width === 390) {
      for (const id of ["assessment", "intelligence"]) {
        await page.locator("#" + id).evaluate(node => node.scrollIntoView({ behavior: "instant", block: "start" }));
        await screenshot(page, id + "-" + width);
      }
    }
    const routeWidths = {};
    for (const path of routes) {
      await render(page, path);
      routeWidths[path] = await overflow(page);
      if (width === 1440 || width === 390) await screenshot(page, path.slice(1) + "-" + width);
    }
    measurements.push({ width, height, landingOverflow, routesWithOverflow: Object.keys(routeWidths).filter(path => routeWidths[path]), states });
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await render(page, "/");
  const reduced = await page.getByTestId("proof-replay").evaluate(node => ({
    position: getComputedStyle(node.firstElementChild).position,
    animationName: getComputedStyle(node.querySelector(".execution-paper")).animationName,
  }));
  if (diagnostics) {
    const recording = await diagnostics.newPage();
    await render(recording, "/");
    await recording.evaluate(() => new Promise(resolve => {
      let start;
      function scroll(timestamp) {
        start ??= timestamp;
        const progress = Math.min(1, Math.max(0, (timestamp - start - 2000) / 64_000));
        window.scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * progress, behavior: "instant" });
        if (timestamp - start < 68_000) requestAnimationFrame(scroll);
        else resolve();
      }
      requestAnimationFrame(scroll);
    }));
    await diagnostics.close();
  }
  const output = { baseURL, measurements, reduced };
  writeFileSync(resolve(destination, "browser-motion.json"), JSON.stringify(output, null, 2) + "\n");
  console.log(JSON.stringify(output));
} finally {
  await browser.close();
}
