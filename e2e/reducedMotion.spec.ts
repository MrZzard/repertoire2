import { expect, type Page, test } from "@playwright/test";
import { start } from "./helpers";

// Issue #5: with `prefers-reduced-motion: reduce` the wrong-move shake and the indeterminate loading bar stop moving,
// but their meaning stays visible (the red ring around the board, a filled loading bar). Without it, both still run.
// The markup is the one TrainView and SetRunner render, styled by the app's own stylesheets.

const MARKUP = `
  <div class="board-wrap flash-bad"><div class="cg-wrap"></div></div>
  <div class="progress tc-indeterminate"><div></div></div>`;

async function styles(page: Page, reducedMotion: "reduce" | "no-preference") {
  await page.emulateMedia({ reducedMotion });
  return page.evaluate((html) => {
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    const wrap = host.querySelector(".cg-wrap");
    const bar = host.querySelector<HTMLElement>(".tc-indeterminate > div");
    if (!wrap || !bar) throw new Error("expected the board and the bar");
    const board = getComputedStyle(wrap);
    const result = {
      shake: board.animationName,
      ring: board.boxShadow,
      slide: getComputedStyle(bar).animationName,
      barWidth: bar.getBoundingClientRect().width,
      barOpacity: Number(getComputedStyle(bar).opacity),
    };
    host.remove();
    return result;
  }, MARKUP);
}

test("reduced motion stills the shake and the loading bar, keeping their meaning", async ({
  page,
}) => {
  await start(page);

  const still = await styles(page, "reduce");
  expect(still.shake, "board shake").toBe("none");
  expect(still.ring, "red ring on a wrong move").toMatch(/0px 0px 0px 4px/);
  expect(still.slide, "loading bar slide").toBe("none");
  expect(still.barWidth, "loading bar stays visible").toBeGreaterThan(0);
  expect(still.barOpacity, "loading bar stays visible").toBeGreaterThan(0);

  const moving = await styles(page, "no-preference");
  expect(moving.shake).toBe("shake");
  expect(moving.ring).toMatch(/0px 0px 0px 4px/);
  expect(moving.slide).toBe("tc-slide");
});
