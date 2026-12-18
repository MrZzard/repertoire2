import { expect, test } from "@playwright/test";
import { defined } from "../src/test/defined";
import { boxOf, start } from "./helpers";

// Issue #4: on a phone the toast sits above the bottom tab bar, so every tab stays visible and tappable while it
// shows; on desktop it stays 24px above the bottom of the window.

const PGN = "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *";

test("the toast leaves the tab bar uncovered", async ({ page }, info) => {
  await start(page, { name: "Toast", pgn: PGN });
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Imported");
  const box = await boxOf(toast);

  if (info.project.name === "phone") {
    const nav = await boxOf(page.locator("nav.nav"));
    expect(
      box.y + box.height,
      "toast bottom vs tab bar top",
    ).toBeLessThanOrEqual(nav.y);
    // Each tab answers a tap at its centre, not the toast.
    const tabs = page.locator("nav.nav button:visible");
    await expect(tabs).not.toHaveCount(0);
    for (let i = 0; i < (await tabs.count()); i++) {
      const tab = await boxOf(tabs.nth(i));
      const hit = await page.evaluate(
        ([x, y]) => !!document.elementFromPoint(x, y)?.closest("nav.nav"),
        [tab.x + tab.width / 2, tab.y + tab.height / 2],
      );
      expect(hit, `tab ${i + 1} is reachable`).toBe(true);
    }
  } else {
    const viewport = defined(page.viewportSize(), "a viewport size");
    expect(viewport.height - (box.y + box.height)).toBeCloseTo(24, 0);
  }
});
