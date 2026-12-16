import { expect, test, type Page } from '@playwright/test';
import { go, move, start } from './helpers';

// Issue #1: a dialog takes keyboard focus when it opens, keeps it while open, and gives it back to the control
// that opened it when it closes (WCAG 2.4.3).

const opener = (page: Page) => page.locator('.studio-section-heading').getByRole('button', { name: 'New repertoire' });

async function openWithKeyboard(page: Page) {
  await opener(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
}

const focusInDialog = (page: Page) => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"], dialog'));

test('a dialog moves focus to its first field when it opens', async ({ page }) => {
  await start(page);
  await openWithKeyboard(page);
  await expect(page.getByRole('dialog').getByPlaceholder(/^e\.g\./)).toBeFocused();
});

test('Tab and Shift+Tab stay inside an open dialog', async ({ page }) => {
  await start(page);
  await openWithKeyboard(page);
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    expect(await focusInDialog(page), `after Tab ${i + 1}`).toBe(true);
  }
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await focusInDialog(page), `after Shift+Tab ${i + 1}`).toBe(true);
  }
});

test('Escape closes a dialog and returns focus to its opener', async ({ page }) => {
  await start(page);
  await openWithKeyboard(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
});

test('Cancel closes a dialog and returns focus to its opener', async ({ page }) => {
  await start(page);
  await openWithKeyboard(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
});

test('a click on the backdrop closes a dialog and returns focus to its opener', async ({ page }) => {
  await start(page);
  await openWithKeyboard(page);
  await page.mouse.click(3, 3);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
});

test('Escape closes a dialog even where the page uses Escape itself, and leaves the page alone', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', "Build's Enter and Escape shortcuts are for a keyboard; the desktop run covers it.");
  // On Build, Escape discards unsaved edits; with a dialog open it must only close the dialog.
  await start(page, { name: 'Test', pgn: '1. e4 *' });
  await move(page, 'd2', 'd4');
  // Build's Enter shortcut acts once the unsaved move shows.
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The unsaved move is still there: saving it again meets the same conflict.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('a dialog opened from a ⋯ menu returns focus to the ⋯ button when it closes', async ({ page }) => {
  await start(page, { name: 'Test', pgn: '1. e4 *' });
  await go(page, 'Overview');
  const more = page.getByRole('button', { name: 'More for Test' });
  await more.click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(more).toBeFocused();
});

test('a click inside a dialog does not close it', async ({ page }) => {
  await start(page);
  await openWithKeyboard(page);
  await page.getByRole('dialog').getByRole('heading').click();
  await expect(page.getByRole('dialog')).toBeVisible();
});
