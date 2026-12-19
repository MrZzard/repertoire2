// What every main screen looks like, light and dark, at the desktop and phone widths: a screenshot of each, compared
// pixel for pixel with the baseline in screens.spec.ts-snapshots/. A CSS change that should not change the look runs
// this spec unchanged; one that should, updates the baselines on purpose (`--update-snapshots`) and says why.
import { expect, type Page, test } from "@playwright/test";
import { start } from "./helpers";

const REP =
  "1. e4 {The main move} e5 2. Nf3 {Develops with tempo} (2. Bc4) Nc6 *";

// A fixed clock, so due counts, dates and greetings read the same on every run.
const NOW = new Date("2026-06-01T10:00:00");

/** Opens the view whose nav button has `title`, and waits until it shows its own content, not the loading state. */
async function open(page: Page, title: string, view: string) {
  await page.locator(`button[title="${title}"]:visible`).first().click();
  await expect(page.locator(".view-loading")).toHaveCount(0);
  await expect(
    page.locator(view === "home" ? ".rep-card" : `.studio-workspace-${view}`),
  ).toBeVisible();
}

const SCREENS: [string, (page: Page) => Promise<void>][] = [
  ["home", (page) => open(page, "Home", "home")],
  [
    "build",
    async (page) => {
      await open(page, "Build", "build");
      await expect(page.locator("cg-board piece").first()).toBeVisible();
    },
  ],
  [
    "tree",
    async (page) => {
      await open(page, "Tree", "tree");
      await expect(page.locator(".tree-svg")).toContainText("2.Bc4");
    },
  ],
  ["train", (page) => open(page, "Train", "train")],
  ["play", (page) => open(page, "Play", "play")],
  ["games", (page) => open(page, "Games", "games")],
  ["checks", (page) => open(page, "Check", "audit")],
  [
    "endgames",
    async (page) => {
      await open(page, "Home", "home");
      await page
        .getByRole("button", { name: /^Endgames/ })
        .first()
        .click();
      await expect(page.getByText("YOUR ENDGAME SCORE")).toBeVisible();
    },
  ],
  ["settings", (page) => open(page, "Settings", "settings")],
];

for (const scheme of ["light", "dark"] as const) {
  test.describe(`SAME-LOOK: ${scheme}`, () => {
    test.use({ colorScheme: scheme });
    // Chromium now and then anti-aliases a few small labels differently (tens of pixels, a different screen each
    // time, one build passing and failing). A CSS change differs on every run, so a retry passes only the same look.
    test.describe.configure({ retries: 2 });

    test(`SAME-LOOK: the main screens look as before, ${scheme}`, async ({
      page,
    }) => {
      await page.clock.setFixedTime(NOW);
      await start(page, { name: "Open games", pgn: REP });
      // The import's toast, gone so it shows on no screenshot.
      await expect(page.locator(".toast")).toHaveCount(0, { timeout: 30_000 });
      for (const [name, open] of SCREENS) {
        await open(page);
        await page.waitForLoadState("networkidle");
        await expect.soft(page).toHaveScreenshot(`${name}-${scheme}.png`, {
          fullPage: true,
          animations: "disabled",
          caret: "hide",
          threshold: 0,
          maxDiffPixels: 0,
        });
      }
    });
  });
}
