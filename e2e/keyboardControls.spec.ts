import { expect, test } from "@playwright/test";
import { go, start } from "./helpers";

// Issue #57: chips, tabs and rows are real controls, reached with Tab and pressed from the keyboard, and they say their
// role and state.

const PGN = "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *";

test("the import dialog's tabs move with the arrows, and a file can be chosen from the keyboard", async ({
  page,
}) => {
  await start(page);
  await go(page, "Games");
  await page
    .getByRole("button", { name: /Add (your first )?games/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Add your games" });
  const lichess = dialog.getByRole("tab", { name: "From Lichess" });
  const pgn = dialog.getByRole("tab", { name: "PGN file" });
  await expect(lichess).toHaveAttribute("aria-selected", "true");
  // Roving focus: Tab reaches the selected tab only.
  await expect(lichess).toHaveAttribute("tabindex", "0");
  await expect(pgn).toHaveAttribute("tabindex", "-1");

  await lichess.focus();
  await page.keyboard.press("ArrowRight");
  await expect(pgn).toBeFocused();
  await expect(pgn).toHaveAttribute("aria-selected", "true");
  await expect(dialog.getByRole("tabpanel")).toContainText("Choose file…");

  // Choosing a file is a button, so Tab reaches it and Enter opens the file chooser.
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose file…" }).focus();
  await page.keyboard.press("Enter");
  await chooser;
});

test("the time-control presets are radio buttons the arrows move through", async ({
  page,
}) => {
  await start(page);
  await go(page, "Play");
  const presets = page.getByRole("group", { name: "Time control presets" });
  const five = presets.getByRole("radio", { name: "5+3" });
  await five.focus();
  await page.keyboard.press("Space");
  await expect(five).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(five).not.toBeChecked();
  await expect(presets.locator("input:focus")).toBeChecked();
});

test("a repertoire card opens with Enter, and the depth chips in Checks are radios", async ({
  page,
}) => {
  await start(page, { name: "Spanish", pgn: PGN });
  await go(page, "Overview");
  const open = page
    .locator(".rep-card")
    .getByRole("button", { name: /Spanish/ })
    .first();
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".rep-move").first()).toBeVisible();

  await go(page, "Check");
  await page.getByText(/^Advanced ·/).click();
  const depth = page.getByRole("group", { name: "Local depth" });
  const sixteen = depth.getByRole("radio", { name: "16" });
  await sixteen.focus();
  await page.keyboard.press("ArrowRight");
  await expect(depth.getByRole("radio", { name: "20" })).toBeChecked();
  await expect(page.getByText(/^Advanced ·.*depth 20/)).toBeVisible();
});
