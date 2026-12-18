// Learn new moves teaches the moves you will meet most often first, and says so; offline, with no counts at all, it
// still teaches.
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
