import type { Page } from "@playwright/test";

export async function navigate(page: Page, url: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      return;
    } catch (error) {
      if (attempt >= 2 || !(error instanceof Error) || !/ERR_NETWORK_CHANGED|ERR_CONNECTION_RESET|ERR_TIMED_OUT|chrome-error:\/\/chromewebdata/.test(error.message)) {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
}
