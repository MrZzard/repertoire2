import { expect, type Page, test } from "@playwright/test";
import { go, start } from "./helpers";

// Issue #6: on a phone, no text that carries information is under 12px, and every control answers a tap anywhere in
// a 40 × 40 square around its centre (its own box, a wrapping label, or an invisible hit area), so a fingertip
// can't land on a neighbour. Links inside a sentence, the chessboard and the tree diagram (zoomed like a map, its
// nodes the size the zoom gives them) are exempt.

const PGN = "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 *";
const MIN_TEXT = 12;
const HALF = 19.5; // probes at ±19.5px from the centre: a 39px square inside the 40px target, for sub-pixel rounding.

/** Every visible text under MIN_TEXT and every control whose 40px square around its centre leaks to something else. */
async function scan(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(
    ([minText, half]) => {
      const exempt = (el: Element) =>
        !!el.closest(
          'cg-container, cg-board, coords, .cg-wrap, .tree-svg, [aria-hidden="true"]',
        );
      const shown = (el: Element) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return (
          r.width > 0 &&
          r.height > 0 &&
          s.visibility !== "hidden" &&
          Number(s.opacity) > 0
        );
      };
      const label = (el: Element) =>
        `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? `.${el.className.trim().split(/\s+/).join(".")}` : ""} "${(el.textContent || el.getAttribute("aria-label") || el.getAttribute("title") || (el as HTMLInputElement).value || "").trim().slice(0, 24)}"`;

      const text: string[] = [];
      for (const el of document.querySelectorAll("body *")) {
        if (exempt(el) || !shown(el)) continue;
        const own = [...el.childNodes].some(
          (n) => n instanceof Text && n.data.trim(),
        );
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (own && size < minText - 0.01) text.push(`${label(el)} ${size}px`);
      }

      const inSentence = (el: Element) => {
        if (el.tagName !== "A") return false;
        const parent = el.parentElement;
        if (!parent) throw new Error(`expected a parent for ${label(el)}`);
        return [...parent.childNodes].some(
          (n) => n !== el && n instanceof Text && n.data.trim(),
        );
      };
      const controls = document.querySelectorAll(
        'button, a[href], select, textarea, input:not([type="hidden"]), summary, [role="button"], [role="tab"], [role="switch"]',
      );
      const small: string[] = [];
      for (const el of controls) {
        if (exempt(el) || !shown(el) || inSentence(el)) continue;
        // A checkbox or radio inside a label answers through the whole label, so the label is the target.
        const target = el.closest("label") ?? el;
        target.scrollIntoView({
          block: "center",
          inline: "center",
          behavior: "instant",
        });
        const r = target.getBoundingClientRect();
        const [cx, cy] = [r.left + r.width / 2, r.top + r.height / 2];
        const points = [
          [cx - half, cy],
          [cx + half, cy],
          [cx, cy - half],
          [cx, cy + half],
        ];
        // The toast floats over the page for a few seconds; a tap under it is the toast's, not a neighbour's.
        const inToast = !!el.closest(".toast");
        const misses = points.filter(([x, y]) => {
          const hit = document
            .elementsFromPoint(x, y)
            .find((h) => inToast || !h.closest(".toast"));
          return !hit || !target.contains(hit);
        });
        if (misses.length)
          small.push(
            `${label(el)} ${Math.round(r.width)}×${Math.round(r.height)}`,
          );
      }
      window.scrollTo(0, 0);
      return { text, small };
    },
    [MIN_TEXT, HALF] as const,
  );
}

async function expectPhoneSizes(page: Page, screen: string) {
  const { text, small } = await scan(page);
  expect.soft(text, `${screen}: text under ${MIN_TEXT}px`).toEqual([]);
  expect.soft(small, `${screen}: controls without a 40px target`).toEqual([]);
}

test("desktop keeps its denser control sizes", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop layout only");
  await start(page, { name: "Ruy", pgn: PGN });
  await go(page, "Tree");
  const height = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => el.getBoundingClientRect().height);
  expect(await height(".tree-toolbar select.input")).toBe(28);
  expect(await height(".tree-toolbar .btn.sm")).toBe(28);
  expect(await height(".studio-appearance-toggle button")).toBe(30);
  // A standard button, field and select, and the repertoire scope picker on Games and Check (`select.input.sm`): 34px.
  await page.evaluate(() => {
    const main = document.querySelector("main");
    if (!main) throw new Error("expected a main element");
    for (const [tag, className] of [
      ["button", "btn"],
      ["input", "input"],
      ["select", "input"],
      ["select", "input sm"],
    ]) {
      const probe = document.createElement(tag);
      probe.className = `${className} probe`;
      main.append(probe);
    }
  });
  expect(
    await page
      .locator(".probe")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height)),
  ).toEqual([34, 34, 34, 34]);
});

test("phone text is at least 12px and every control has a 40px target", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "phone", "phone layout only");
  test.setTimeout(300_000);
  await start(page, { name: "Ruy", pgn: PGN });
  for (const view of [
    "Overview",
    "Build",
    "Tree",
    "Train",
    "Play",
    "Games",
    "Check",
  ] as const) {
    await go(page, view);
    await expectPhoneSizes(page, view);
  }
  await page.locator(".topbar .topbar-settings").click();
  await expectPhoneSizes(page, "Settings");
});
