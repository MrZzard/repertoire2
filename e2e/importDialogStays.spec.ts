import { expect, test, type Page } from '@playwright/test';
import { offline, start } from './helpers';

// Issue #28: the Repertoire 1 import dialog stays open while the import saves, even when the import adds the first
// player (which swaps onboarding for the main screen) or starts from Settings; it closes with its toast once saved,
// and stays open with the error when saving fails.

const TITLE = 'Move your Repertoire 1 studies?';

/** Puts a Repertoire 1 player with one repertoire in this browser's old database. */
async function seedLegacy(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('repertoire-data', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('app');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const rep = {
      id: 'legacy-rep', profileId: 'legacy-player', name: 'Old repertoire', side: 'white',
      positions: {}, notes: {}, cards: {}, engine: {}, createdAt: 1700000000000, updatedAt: 1700000000000,
    };
    const data = {
      version: 1, profiles: [{ id: 'legacy-player', name: 'Old player', color: '#467c50', ratings: [1500], speeds: ['rapid'] }],
      repertoires: [rep], activeProfileId: 'legacy-player', activeRepId: rep.id, lastBackupAt: null, deleted: {},
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('app', 'readwrite');
      tx.objectStore('app').put(data, 'data');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
}

/** Holds every IndexedDB write that completes from here, until `releaseWrites` lets them through. */
async function holdWrites(page: Page) {
  await page.evaluate(() => {
    const held: (() => void)[] = [];
    (window as unknown as { releaseWrites: () => void }).releaseWrites = () => held.splice(0).forEach((f) => f());
    Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
      configurable: true,
      set(fn: (e: Event) => void) {
        held.push(() => fn.call(this, new Event('complete')));
      },
    });
  });
}

const releaseWrites = (page: Page) => page.evaluate(() => (window as unknown as { releaseWrites: () => void }).releaseWrites());

/** Makes every IndexedDB write from here fail, as when browser storage is full. */
async function failWrites(page: Page) {
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('Storage is full', 'QuotaExceededError'); };
  });
}

async function firstVisit(page: Page) {
  await offline(page);
  await page.goto('/');
  await seedLegacy(page);
  await page.reload();
  return page.getByRole('dialog', { name: TITLE });
}

test('on a first visit, the dialog shows Importing… until the import is saved, then closes with its toast', async ({ page }) => {
  const dialog = await firstVisit(page);
  await expect(dialog.getByRole('button', { name: 'Import missing data' })).toBeVisible();
  await holdWrites(page);
  await dialog.getByRole('button', { name: 'Import missing data' }).click();

  await expect(dialog.getByRole('button', { name: 'Importing…' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(dialog.getByRole('button', { name: 'Importing…' })).toBeVisible();

  await releaseWrites(page);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Imported 1 repertoire' })).toBeVisible();
});

test('on a first visit, a failed save keeps the dialog open with its error', async ({ page }) => {
  const dialog = await firstVisit(page);
  await expect(dialog.getByRole('button', { name: 'Import missing data' })).toBeVisible();
  await failWrites(page);
  await dialog.getByRole('button', { name: 'Import missing data' }).click();

  await expect(dialog.getByRole('alert')).toHaveText('Saving the imported repertoires failed. Check browser storage.');
  await page.waitForTimeout(500);
  await expect(dialog.getByRole('alert')).toBeVisible();
});

test('from Settings, the dialog shows Importing… until the import is saved, then closes with its toast', async ({ page }) => {
  await start(page);
  // The new player must be on disk before the reload, or onboarding comes back.
  await expect.poll(() => page.evaluate(() => new Promise<number>((resolve) => {
    const req = indexedDB.open('repertoire2-data');
    req.onsuccess = () => {
      const get = req.result.transaction('app').objectStore('app').get('data');
      get.onsuccess = () => { resolve((get.result as { profiles?: unknown[] } | undefined)?.profiles?.length ?? 0); req.result.close(); };
    };
  }))).toBe(1);
  await seedLegacy(page);
  await page.reload();
  const dialog = page.getByRole('dialog', { name: TITLE });
  await dialog.getByRole('button', { name: 'Not now' }).click();
  await expect(dialog).toHaveCount(0);
  const sidebar = page.locator('.topbar .nav .studio-nav-settings');
  if (await sidebar.isVisible()) await sidebar.click();
  else await page.locator('.topbar .topbar-settings').click();
  await page.getByRole('button', { name: 'Find old app in this browser' }).click();
  // Finding the old data reads IndexedDB too, so writes are held only once the dialog is up.
  await expect(dialog.getByRole('button', { name: 'Import missing data' })).toBeVisible();
  await holdWrites(page);
  await dialog.getByRole('button', { name: 'Import missing data' }).click();

  await expect(dialog.getByRole('button', { name: 'Importing…' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(dialog.getByRole('button', { name: 'Importing…' })).toBeVisible();

  await releaseWrites(page);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Imported 1 repertoire' })).toBeVisible();
});
