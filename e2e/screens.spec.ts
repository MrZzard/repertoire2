// What every main screen looks like, light and dark, at the desktop and phone widths: a screenshot of each, compared
// pixel for pixel with the baseline in screens.spec.ts-snapshots/. A CSS change that should not change the look runs
// this spec unchanged; one that should, updates the baselines on purpose (`--update-snapshots`) and says why.
// Besides the screens as they first open, it shoots the states they don't show (explorer rows, comments in training,
// captured pieces, insights, a loading view). The baselines are renders of the loop sandbox's Chromium, so the spec
// is skipped in any other browser (CI and Windows run Playwright's own, whose text renders differently).
import { expect, type Locator, type Page, test } from "@playwright/test";
import { explorerAnswers, move, start } from "./helpers";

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

const EXACT = {
  animations: "disabled",
  caret: "hide",
  threshold: 0,
  maxDiffPixels: 0,
} as const;

/** Compares the whole page with its baseline, pixel for pixel, with `mask` (what varies from run to run) painted over. */
const shot = (page: Page, name: string, mask: Locator[] = []) =>
  expect.soft(page).toHaveScreenshot(name, { fullPage: true, ...EXACT, mask });

/** Compares one part of the page with its baseline, pixel for pixel. */
const part = (target: Locator, name: string) =>
  expect.soft(target).toHaveScreenshot(name, EXACT);

/**
 * Skips a state shot on the phone: there the labels in these states (table headers, badges, tabs) render a pixel apart
 * from run to run on the same CSS, old or new, as a part shot and as a full-page one, so no baseline holds.
 */
const desktopOnly = () =>
  test.skip(
    test.info().project.name === "phone",
    "the phone renders these labels differently from run to run",
  );

/** A fresh start with `rep`, its import's toast gone so it shows on no screenshot. */
async function begin(page: Page, rep: Parameters<typeof start>[1]) {
  await page.clock.setFixedTime(NOW);
  await start(page, rep);
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 30_000 });
}

// Black is a rook and two pawns down for a knight after 6.Qxh8, and to move: so Play shows captured pieces of two
// kinds on each side's bar without waiting for the opponent.
const DOWN_A_ROOK =
  "1. e4 e5 2. Nf3 f6 3. Nxe5 fxe5 4. Qh5+ g6 5. Qxe5+ Qe7 6. Qxh8 *";
const DOWN_A_ROOK_SQUARES = [
  ["e2", "e4"],
  ["e7", "e5"],
  ["g1", "f3"],
  ["f7", "f6"],
  ["f3", "e5"],
  ["f6", "e5"],
  ["d1", "h5"],
  ["g7", "g6"],
  ["h5", "e5"],
  ["d8", "e7"],
  ["e5", "h8"],
] as const;

const LEARN_SQUARES: Record<string, [string, string]> = {
  e4: ["e2", "e4"],
  Nf3: ["g1", "f3"],
  Bc4: ["f1", "c4"],
};

// The baselines are renders of the loop sandbox's own Chromium (PLAYWRIGHT_CHROMIUM_PATH, see playwright.config.ts).
// Playwright's own browser, which CI and Windows run, lays text out differently (pages tens of pixels taller or
// shorter), so the comparison only means something in that browser.
test.skip(
  process.platform !== "linux" || !process.env.PLAYWRIGHT_CHROMIUM_PATH,
  "the baselines are renders of the sandbox's Chromium (PLAYWRIGHT_CHROMIUM_PATH)",
);

for (const scheme of ["light", "dark"] as const) {
  test.describe(`SAME-LOOK: ${scheme}`, () => {
    test.use({ colorScheme: scheme });
    // Chromium now and then anti-aliases a few small labels differently (tens of pixels, a different screen each
    // time, one build passing and failing). A CSS change differs on every run, so a retry passes only the same look.
    test.describe.configure({ retries: 2 });

    test(`SAME-LOOK: the main screens look as before, ${scheme}`, async ({
      page,
    }) => {
      await begin(page, { name: "Open games", pgn: REP });
      for (const [name, open] of SCREENS) {
        await open(page);
        await page.waitForLoadState("networkidle");
        await shot(page, `${name}-${scheme}.png`);
      }
    });

    test(`SAME-LOOK: Build's explorer rows, in the repertoire and a gap, ${scheme}`, async ({
      page,
    }) => {
      desktopOnly();
      await explorerAnswers(page);
      await begin(page, {
        name: "Open games",
        side: "black",
        pgn: "1. e4 e5 *",
      });
      await open(page, "Build", "build");
      await expect(page.locator(".explorer-table tbody tr.in-rep")).toHaveCount(
        1,
      );
      await expect(page.locator(".explorer-table tbody tr.is-gap")).toHaveCount(
        1,
      );
      await page.mouse.move(0, 0);
      await page.waitForLoadState("networkidle");
      await part(
        page.locator(".explorer-table"),
        `build-explorer-${scheme}.png`,
      );
    });

    test(`SAME-LOOK: a practised line with the author's comments, ${scheme}`, async ({
      page,
    }) => {
      desktopOnly();
      await begin(page, { name: "Open games", pgn: REP });
      await open(page, "Train", "train");
      await page
        .locator("main button", { hasText: "Open games" })
        .first()
        .click();
      await page.getByRole("button", { name: /Practice all lines/ }).click();
      await expect(page.locator(".feedback")).toHaveText("Your move.");
      await move(page, "e2", "e4");
      await expect(page.locator(".train-context")).toHaveText("1. e4 e5");
      await expect(page.locator(".feedback")).toHaveText("Your move.");
      await expect(page.locator(".author-text")).toContainText("The main move");
      await page.mouse.move(0, 0);
      await part(
        page.locator(".card:has(> .author-text)"),
        `train-comments-${scheme}.png`,
      );
    });

    test(`SAME-LOOK: a learnt move's comment carried to the next card, ${scheme}`, async ({
      page,
    }) => {
      desktopOnly();
      await begin(page, { name: "Open games", pgn: REP });
      await open(page, "Train", "train");
      await page.getByRole("button", { name: "Start learning" }).click();
      const feedback = page.locator(".feedback");
      const carried = page.locator(".carried .author-text");
      // The three new moves are taught, then asked back from memory: once 1.e4 is found, its comment stays in view.
      for (let step = 0; step < 12 && !(await carried.count()); step++) {
        await expect(feedback).toHaveText(
          /New move: play|What do you play here/,
        );
        await page.waitForTimeout(600);
        const taught = /New move: play ([^\s.,!]+)/.exec(
          await feedback.innerText(),
        );
        const line = await page.locator(".train-context").innerText();
        const san =
          taught?.[1] ?? (line === "Starting position" ? "e4" : "Nf3");
        const squares = LEARN_SQUARES[san];
        if (!squares) throw new Error(`No squares for the move "${san}"`);
        await move(page, ...squares);
        await page.waitForTimeout(400);
        const next = page.getByRole("button", { name: "Continue" });
        if (await next.count()) await next.click();
        await page.waitForTimeout(400);
      }
      await expect(carried).toContainText("The main move");
      await page.mouse.move(0, 0);
      await part(
        page.locator(".card:has(> .carried)"),
        `train-carried-${scheme}.png`,
      );
    });

    test(`SAME-LOOK: a game in Play with captured pieces, ${scheme}`, async ({
      page,
    }) => {
      await begin(page, {
        name: "Down a rook",
        side: "black",
        pgn: DOWN_A_ROOK,
      });
      await open(page, "Build", "build");
      for (const [from, to] of DOWN_A_ROOK_SQUARES) {
        await move(page, from, to);
        // The piece's slide, so the next tap lands on the board as it stands.
        await page.waitForTimeout(300);
      }
      await page.getByRole("button", { name: "Play from here" }).click();
      await expect(page.locator(".studio-play-setup")).toContainText("Qxh8");
      await page.getByRole("button", { name: /Black$/ }).click();
      await page.getByRole("button", { name: /Start game|and start/ }).click();
      await expect(page.locator(".captured.cg-wrap > .gap")).toHaveCount(1, {
        timeout: 60_000,
      });
      await page.mouse.move(0, 0);
      await page.waitForLoadState("networkidle");
      await shot(page, `play-captured-${scheme}.png`, [
        page.getByRole("timer"),
      ]);
    });

    test(`SAME-LOOK: Games insights comparing repertoires, ${scheme}`, async ({
      page,
    }) => {
      desktopOnly();
      await begin(page, { name: "Open games", side: "black", pgn: REP });
      await open(page, "Games", "games");
      await page.getByRole("button", { name: "Add your first games" }).click();
      const dialog = page.locator(".dialog");
      await dialog.locator(".chip", { hasText: "PGN file" }).click();
      await dialog
        .locator("textarea")
        .fill(
          '[White "Opponent"]\n[Black "Me"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0\n',
        );
      await dialog.locator("select").selectOption("Me");
      await dialog.locator("button.primary").click();
      await expect(page.locator(".game-row .game-stats")).toContainText("%", {
        timeout: 90_000,
      });
      await page.getByRole("tab", { name: "Insights" }).click();
      await expect(page.locator(".rep-compare tr.on")).toHaveCount(1);
      await expect(page.locator(".toast")).toHaveCount(0, { timeout: 30_000 });
      await page.mouse.move(0, 0);
      await page.waitForLoadState("networkidle");
      await part(page.locator(".rep-compare"), `games-insights-${scheme}.png`);
    });

    test.describe(() => {
      // Without the service worker, a view's code is a request the test can hold back.
      test.use({ serviceWorkers: "block" });

      test(`SAME-LOOK: a view's loading state, ${scheme}`, async ({ page }) => {
        await begin(page, undefined);
        await page.route(/\/assets\/SettingsView-[^/]*\.js$/, () => {
          // Never answered: the loading state stays for the screenshot.
        });
        await page.locator('button[title="Settings"]:visible').first().click();
        await expect(page.locator("main .view-loading")).toBeVisible();
        await expect(page.locator(".save-indicator")).toContainText("Saved");
        await shot(page, `loading-${scheme}.png`);
      });
    });
  });
}
