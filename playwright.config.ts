import { defineConfig, devices } from "@playwright/test";

// Smoke tests: the main routes through the app in a real browser, against the production build (`npm run build`
// first). Run with `npm run e2e`. Desktop and phone width; nothing leaves the machine (see e2e/helpers.ts).
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  // CI runners run nothing else, so use every core; Playwright's default is half of them. Locally, keep that default.
  workers: process.env.CI ? "100%" : undefined,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:4173/",
    // The app follows the browser's language; the tests read its UK English.
    locale: "en-GB",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // The loop's sandbox sets this to the image's own Chromium, since Playwright's browser download stalls there.
    // Unset elsewhere, so Windows and CI use Playwright's browser.
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH },
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1360, height: 900 },
      },
    },
    {
      name: "phone",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
    },
  ],
  webServer: {
    command: "npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173/",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
