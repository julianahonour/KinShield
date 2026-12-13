import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.KINSHIELD_WEB_URL ?? "http://127.0.0.1:3100";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 35_000,
  workers: 1,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: process.env.KINSHIELD_WEB_URL ? undefined : {
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
