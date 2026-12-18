import { expect, test } from "@playwright/test";
import { go, start } from "./helpers";

// Running text on the Overview keeps to a readable measure on a desktop screen: at most about 75 characters a line.
// The measure is the room a line has, not the length of today's copy, so a longer sentence or another language
// wraps in time too.

test("line-length: running text on the Overview has room for at most 75 characters a line on a desktop screen", async ({
  page,
}) => {
  test.skip(test.info().project.name !== "desktop", "about desktop widths");
  await start(page, {
    name: "Open Games – Black",
    side: "black",
    pgn: "1. e4 e5 2. Nf3 Nc6 *",
  });
  await go(page, "Overview");
  const home = page.locator(".studio-home");
  await expect(home).toBeVisible();

  const wide = await home.evaluate((root) => {
    const sample =
      "Practise the lines you know, then grow your repertoire where your games go.";
    const canvas = document.createElement("canvas").getContext("2d");
    if (!canvas) throw new Error("expected a 2d canvas context");
    const found: { chars: number; text: string }[] = [];
    for (const el of root.querySelectorAll("*")) {
      // Running text: an element holding a sentence of its own, four words or more ending in a full stop, a question
      // mark or an exclamation mark (so labels and move lists don't count).
      const own = [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent)
        .join("")
        .trim();
      if (own.split(/\s+/).length < 4 || !/[.?!]$/.test(own)) continue;
      let block = el as HTMLElement;
      while (
        getComputedStyle(block).display.startsWith("inline") &&
        block.parentElement
      )
        block = block.parentElement;
      const style = getComputedStyle(block);
      const room =
        block.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      const text = getComputedStyle(el);
      canvas.font = `${text.fontWeight} ${text.fontSize} ${text.fontFamily}`;
      canvas.letterSpacing =
        text.letterSpacing === "normal" ? "0px" : text.letterSpacing;
      const perChar = canvas.measureText(sample).width / sample.length;
      found.push({ chars: Math.round(room / perChar), text: own.slice(0, 60) });
    }
    return found;
  });

  expect(wide.length).toBeGreaterThan(0);
  expect(wide.filter((w) => w.chars > 75)).toEqual([]);
});
