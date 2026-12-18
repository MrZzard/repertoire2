import { expect, test } from "@playwright/test";
import { move, start } from "./helpers";

// A tiny hand-written course (no material from real courses): one Lichess pattern and one of its own.
const PGN = `[White "1. BACK RANK MATE"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"]

{The king is shut in by its own pawns.} 1. Ra8# *

[White "2. MY OWN MATE"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1"]

1. Rd8# {Same idea on d8.} *
`;

test("your material: import a course, its own pattern test, the author’s text afterwards", async ({
  page,
}) => {
  await start(page);
  await page.locator('nav.nav button[title="Skills"]').first().click();
  await page.getByRole("tab", { name: /Your material/ }).click();
  await page.getByTestId("course-file").setInputFiles({
    name: "My_Mates.pgn",
    mimeType: "application/x-chess-pgn",
    buffer: Buffer.from(PGN),
  });
  const card = page.locator(".course-card", { hasText: "My Mates" });
  await expect(card).toContainText("Mating patterns · 2 positions");
  await expect(card.getByLabel("Where “BACK RANK MATE” goes")).toHaveValue(
    "mate:backRankMate",
  );
  await expect(card.getByLabel("Where “MY OWN MATE” goes")).toHaveValue(
    "mate-new",
  );

  await page.getByRole("tab", { name: /Endgames/ }).click();
  const test1 = page.locator(".eg-test", { hasText: "My Own Mate" });
  await test1.getByRole("button", { name: "Test 1" }).click();
  await expect(
    page.locator(':text("White to move: find the best move"):visible').first(),
  ).toBeVisible();
  await move(page, "d1", "d8");
  await expect(page.locator(".feedback.good")).toContainText("Solved");
  await expect(page.locator(".course-notes")).toContainText("Same idea on d8.");
});

const TACTICS = `[White "1. WINDMILL"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"]

{A windmill starts with a check.} 1. Ra8# *

[White "2. MIXED TACTICS"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1"]

1. Rd8# *
`;

test("your material: tactics chapters become a motif of their own and a mixed test", async ({
  page,
}) => {
  await start(page);
  await page.locator('nav.nav button[title="Skills"]').first().click();
  await page.getByRole("tab", { name: /Your material/ }).click();
  await page.getByTestId("course-file").setInputFiles({
    name: "My_Tactics.pgn",
    mimeType: "application/x-chess-pgn",
    buffer: Buffer.from(TACTICS),
  });
  const card = page.locator(".course-card", { hasText: "My Tactics" });
  await expect(card).toContainText("Tactics");
  await card.locator("select").first().selectOption("tactics");
  await expect(card.getByLabel("Where “WINDMILL” goes")).toHaveValue(
    "tactic-new",
  );
  await expect(card.getByLabel("Where “MIXED TACTICS” goes")).toHaveValue(
    "tactic-test",
  );

  await page.getByRole("tab", { name: /Tactics/ }).click();
  await page.getByLabel("Start rating").fill("1500");
  await page.getByRole("button", { name: "Start with 1500" }).click();
  // The windmill is bonus practice in "Your courses", not a motif of the path.
  await expect(
    page.locator("button.tc-motif", { hasText: "Windmill · 1" }),
  ).toBeVisible();
  const tests = page.locator(".eg-section", { hasText: "Mixed Tactics" });
  await tests.getByRole("button", { name: "Take the test" }).click();
  await expect(
    page.locator(':text("White to move: find the best move"):visible').first(),
  ).toBeVisible();
  await move(page, "d1", "d8");
  await expect(page.locator(".feedback.good")).toContainText("Solved");
});

const FORKS = `[White "1. FORK"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"]

1. Ra8# *

[White "Example 2"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1"]

1. Rd8# *
`;

test("your material: a chapter played in order goes on where you stopped", async ({
  page,
}) => {
  await start(page);
  await page.locator('nav.nav button[title="Skills"]').first().click();
  await page.getByLabel("Start rating").fill("1500");
  await page.getByRole("button", { name: "Start with 1500" }).click();
  await page.getByRole("tab", { name: /Your material/ }).click();
  await page.getByTestId("course-file").setInputFiles({
    name: "Forks.pgn",
    mimeType: "application/x-chess-pgn",
    buffer: Buffer.from(FORKS),
  });
  const card = page.locator(".course-card", { hasText: "Forks" });
  await card.locator("select").first().selectOption("tactics");
  await page.getByRole("tab", { name: /Tactics/ }).click();
  const bonus = page.locator("section", {
    has: page.getByRole("heading", { name: "Your courses" }),
  });
  await bonus.locator("button.tc-motif", { hasText: "Fork · 2" }).click();
  await move(page, "a1", "a8");
  await expect(page.locator(".feedback.good")).toContainText("Solved");
  await page.getByRole("button", { name: "Stop" }).click();
  await bonus.locator("button.tc-motif", { hasText: "Fork · 1/2" }).click();
  await expect(page.getByText(/2 of 2/).first()).toBeAttached();
});

// Lichess, answered here: every puzzle is the same scholar's mate (after 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6, White mates).
let served = 0;
async function fakeLichess(page: import("@playwright/test").Page) {
  await page.route(/lichess\.org\/api\/puzzle\/batch\//, (route) => {
    const puzzles = Array.from({ length: 50 }, () => ({
      puzzle: {
        id: `fake${served++}`,
        rating: 1200,
        themes: ["fork"],
        solution: ["h5f7"],
        initialPly: 5,
      },
      game: { pgn: "e4 e5 Qh5 Nc6 Bc4 Nf6" },
    }));
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ puzzles }),
    });
  });
}

test("tactics path: a Learn set stopped halfway goes on where you stopped", async ({
  page,
}) => {
  await start(page);
  await fakeLichess(page);
  await page.locator('nav.nav button[title="Skills"]').first().click();
  await page.getByLabel("Start rating").fill("1500");
  await page.getByRole("button", { name: "Start with 1500" }).click();
  const mod = page.locator(".eg-section", { hasText: "Foundations" }).first();
  if (await mod.getByRole("button", { name: "All steps" }).isVisible())
    await mod.getByRole("button", { name: "All steps" }).click();
  await mod.locator("button.tc-motif", { hasText: /^Fork/ }).click();
  await expect(
    page.getByText("8 to go", { exact: true }).first(),
  ).toBeAttached();
  for (const left of [7, 6]) {
    await move(page, "h5", "f7");
    await page.getByRole("button", { name: /^Next/ }).first().click();
    await expect(
      page.getByText(`${left} to go`, { exact: true }).first(),
    ).toBeAttached();
  }
  await page.getByRole("button", { name: "Stop" }).click();
  await mod.locator("button.tc-motif", { hasText: /^Fork/ }).click();
  await expect(
    page.getByText("6 to go", { exact: true }).first(),
  ).toBeAttached();
});
