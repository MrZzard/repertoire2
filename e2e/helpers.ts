import { expect, type Locator, type Page, test } from "@playwright/test";
import { defined } from "../src/test/defined";

/** Keeps the tests on this machine: everything outside the local server is refused (Lichess, GitHub, fonts…). */
export async function offline(page: Page) {
  await page
    .context()
    .route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) => route.abort());
}

/** A fresh start: the first screen, a player, and optionally a first repertoire from a PGN. */
export async function start(
  page: Page,
  rep?: { name: string; side?: "white" | "black"; pgn: string },
) {
  await offline(page);
  await page.goto("/");
  await page.getByPlaceholder("Name").fill("Tester");
  await page.getByRole("button", { name: "Get started" }).click();
  if (!rep) return;
  await page
    .locator(".studio-section-heading")
    .getByRole("button", { name: "New repertoire" })
    .click();
  const dialog = page.locator(".dialog");
  await dialog.getByPlaceholder(/^e\.g\./).fill(rep.name);
  if (rep.side === "black")
    await dialog.getByRole("button", { name: /Black/ }).click();
  await dialog.locator("textarea").fill(rep.pgn);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toHaveCount(0);
}

/** The Lichess database answers for every position: 1.e4, 1.d4 and 1.a3, so a black repertoire of 1.e4 e5 shows a
 *  row in the repertoire (e4), a gap (d4) and neither (a3). Call before `start`: it sets a Lichess token. */
export async function explorerAnswers(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem("repertoire2-lichess-token", "test-token"),
  );
  await page.route(/explorer\.lichess\.org\//, (route) =>
    route.fulfill({
      json: {
        white: 36000,
        draws: 24000,
        black: 30500,
        moves: [
          {
            uci: "e2e4",
            san: "e4",
            white: 20000,
            draws: 13000,
            black: 17000,
            averageRating: 1900,
          },
          {
            uci: "d2d4",
            san: "d4",
            white: 16000,
            draws: 11000,
            black: 13000,
            averageRating: 1950,
          },
          {
            uci: "a2a3",
            san: "a3",
            white: 0,
            draws: 0,
            black: 500,
            averageRating: 1700,
          },
        ],
      },
    }),
  );
}

export const go = (
  page: Page,
  view: "Overview" | "Build" | "Tree" | "Train" | "Play" | "Check" | "Games",
) =>
  page
    .locator(`nav.nav button[title="${view === "Overview" ? "Home" : view}"]`)
    .click();

type WritesFailing = { allowWrites: () => void };

/** Makes every IndexedDB write from here fail, as when browser storage is full, until `allowWrites`. */
export async function failWrites(page: Page) {
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    (window as unknown as WritesFailing).allowWrites = () => {
      IDBObjectStore.prototype.put = put;
    };
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    };
  });
}

/** Lets IndexedDB writes through again, as when storage has been freed. */
export const allowWrites = (page: Page) =>
  page.evaluate(() => (window as unknown as WritesFailing).allowWrites());

/** WCAG contrast ratio between the text colour and the background colour of the first element matching `selector`. */
export async function textContrast(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      const luminance = (css: string) => {
        const channels = css.match(/[\d.]+/g);
        if (!channels) throw new Error(`expected an rgb colour, got ${css}`);
        const [r, g, b] = channels.slice(0, 3).map((v) => {
          const c = Number(v) / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const [hi, lo] = [
        luminance(style.color),
        luminance(style.backgroundColor),
      ].sort((a, b) => b - a);
      return (hi + 0.05) / (lo + 0.05);
    });
}

/** Where `locator`'s element sits on screen; fails naming the locator when it is not visible. */
export async function boxOf(locator: Locator) {
  return defined(await locator.boundingBox(), `a box for ${locator}`);
}

/** Plays a move on the board by tapping (or clicking) its two squares. */
export async function move(
  page: Page,
  from: string,
  to: string,
  board = page.locator("cg-board").first(),
) {
  const box = await boxOf(board);
  const black = await board.evaluate(
    (el) => !!el.closest(".orientation-black"),
  );
  const size = box.width / 8;
  const at = (sq: string) => {
    const f = sq.charCodeAt(0) - 97;
    const r = Number(sq[1]) - 1;
    return {
      x: box.x + ((black ? 7 - f : f) + 0.5) * size,
      y: box.y + ((black ? r : 7 - r) + 0.5) * size,
    };
  };
  const touch = !!test.info().project.use.hasTouch;
  for (const sq of [from, to]) {
    const { x, y } = at(sq);
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }
}
