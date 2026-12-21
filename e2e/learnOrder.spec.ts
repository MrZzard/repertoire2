// Learn new moves teaches the moves you will meet most often first, and says so; offline, with no counts at all, it
// still teaches, with whole lines on as well as off.
import { expect, test } from "@playwright/test";
import { go, start } from "./helpers";

const REP = "1. e4 e5 2. Nf3 Nc6 *";

test("bar-note, wait-for-counts: Learn new moves names its order and teaches with no counts", async ({
  page,
}) => {
  await start(page, { name: "Open games", pgn: REP });
  await go(page, "Train");
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page.locator(".today-bar")).toContainText(
    "· most played lines first",
  );
  await expect(page.locator(".feedback")).toContainText("New move: play e4");
});

test("replay-line.e2e: the first card of a session shows its position once its lead-up is replayed", async ({
  page,
}) => {
  await start(page, { name: "Open games", side: "black", pgn: REP });
  await go(page, "Train");
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page.locator(".feedback")).toContainText("New move: play e5");
  // chessground keeps each piece's square on its element.
  const squares = (piece: string) =>
    page
      .locator(`.train cg-board piece.${piece}`)
      .evaluateAll((els) =>
        els.map((e) => (e as HTMLElement & { cgKey?: string }).cgKey).sort(),
      );
  await expect
    .poll(() => squares("white.pawn"))
    .toEqual(["a2", "b2", "c2", "d2", "e4", "f2", "g2", "h2"]);
});

test("line-batches.e2e: with whole lines on, Learn new moves teaches with no counts", async ({
  page,
}) => {
  await start(page, { name: "Open games", pgn: REP });
  await go(page, "Train");
  await page.getByRole("tab", { name: /Open games/ }).click();
  await page.getByText(/^Settings ·/).click();
  await page.getByRole("checkbox", { name: /Play whole lines/ }).check();
  await page.getByRole("tab", { name: /Today/ }).click();
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page.locator(".feedback")).toContainText("New move: play e4");
});
