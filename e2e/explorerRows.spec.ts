import { expect, type Locator, type Page, test } from "@playwright/test";
import { go, start } from "./helpers";

// The Explorer on Build marks the moves already in the repertoire and the gaps, so they stand out from the other rows at
// a glance, in both themes, without a coloured bar down one side of the row.

/** The Lichess database answers for the starting position: 1.e4 (in the repertoire), 1.d4 (a gap) and 1.a3 (neither). */
async function explorerAnswers(page: Page) {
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

/** The background of a row's cells, and whether any cell has a stripe down one side (an inset shadow or a lopsided border). */
const look = (row: Locator) =>
  row.locator("td").evaluateAll((cells) => {
    const styles = cells.map((td) => getComputedStyle(td));
    return {
      background: styles[0].backgroundColor,
      sameAcross: styles.every(
        (s) => s.backgroundColor === styles[0].backgroundColor,
      ),
      sideStripe: styles.some(
        (s) =>
          s.boxShadow !== "none" || s.borderLeftWidth !== s.borderRightWidth,
      ),
    };
  });

for (const theme of ["Light", "Dark"] as const) {
  test(`row-markers: ${theme.toLowerCase()} theme, repertoire and gap rows each have their own tint, with no side stripe`, async ({
    page,
  }) => {
    await explorerAnswers(page);
    await start(page, {
      name: "Open Games – Black",
      side: "black",
      pgn: "1. e4 e5 *",
    });
    await page.getByRole("button", { name: `${theme} theme` }).click();
    await go(page, "Build");
    const table = page.locator(".explorer-table");
    await expect(table.locator("tbody tr")).toHaveCount(3);
    await page.mouse.move(0, 0);

    const mine = await look(
      table.locator("tbody tr", {
        has: page.locator("td.san", { hasText: /^e4$/ }),
      }),
    );
    const gap = await look(
      table.locator("tbody tr", {
        has: page.locator("td.san", { hasText: /^d4$/ }),
      }),
    );
    const plain = await look(
      table.locator("tbody tr", {
        has: page.locator("td.san", { hasText: /^a3$/ }),
      }),
    );

    expect(
      new Set([mine.background, gap.background, plain.background]).size,
    ).toBe(3);
    expect([mine.sameAcross, gap.sameAcross]).toEqual([true, true]);
    expect([mine.sideStripe, gap.sideStripe, plain.sideStripe]).toEqual([
      false,
      false,
      false,
    ]);
  });

  test(`row-markers: ${theme.toLowerCase()} theme, a hovered repertoire or gap row keeps its own tint`, async ({
    page,
  }) => {
    test.skip(test.info().project.name !== "desktop", "hover is for a pointer");
    await explorerAnswers(page);
    await start(page, {
      name: "Open Games – Black",
      side: "black",
      pgn: "1. e4 e5 *",
    });
    await page.getByRole("button", { name: `${theme} theme` }).click();
    await go(page, "Build");
    const table = page.locator(".explorer-table");
    await expect(table.locator("tbody tr")).toHaveCount(3);

    const hovered = async (san: string) => {
      const row = table.locator("tbody tr", {
        has: page.locator("td.san", { hasText: new RegExp(`^${san}$`) }),
      });
      await row.hover();
      return (await look(row)).background;
    };
    const [mine, gap, plain] = [
      await hovered("e4"),
      await hovered("d4"),
      await hovered("a3"),
    ];

    expect(new Set([mine, gap, plain]).size).toBe(3);
  });
}
