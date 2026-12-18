import { expect, type Page, test } from "@playwright/test";
import { allowWrites, failWrites, offline, start } from "./helpers";

// Issue #28: the Repertoire 1 import dialog stays open while the import saves, even when the import adds the first
// player (which swaps onboarding for the main screen) or starts from Settings; it closes with its toast once saved,
// and stays open with the error when saving fails.

const TITLE = "Move your Repertoire 1 studies?";

/** Puts a Repertoire 1 player with one repertoire, and with `withGame` one played game, in this browser's old database. */
async function seedLegacy(page: Page, withGame = false) {
  await page.evaluate(async (withGame) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("repertoire-data", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("app");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const rep = {
      id: "legacy-rep",
      profileId: "legacy-player",
      name: "Old repertoire",
      side: "white",
      positions: {},
      notes: {},
      cards: {},
      engine: {},
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    };
    const data = {
      version: 1,
      profiles: [
        {
          id: "legacy-player",
          name: "Old player",
          color: "#467c50",
          ratings: [1500],
          speeds: ["rapid"],
        },
      ],
      repertoires: [rep],
      activeProfileId: "legacy-player",
      activeRepId: rep.id,
      lastBackupAt: null,
      deleted: {},
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("app", "readwrite");
      tx.objectStore("app").put(data, "data");
      // Only its presence matters: it shows the dialog's game history choice.
      if (withGame)
        tx.objectStore("app").put(
          {
            version: 1,
            games: [{ id: "legacy-game", profileId: "legacy-player" }],
            deleted: {},
          },
          "games",
        );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, withGame);
}

/** Holds every IndexedDB write that completes from here, until `releaseWrites` lets them through. */
async function holdWrites(page: Page) {
  await page.evaluate(() => {
    const held: (() => void)[] = [];
    (window as unknown as { releaseWrites: () => void }).releaseWrites = () => {
      for (const f of held.splice(0)) f();
    };
    Object.defineProperty(IDBTransaction.prototype, "oncomplete", {
      configurable: true,
      set(fn: (e: Event) => void) {
        held.push(() => fn.call(this, new Event("complete")));
      },
    });
  });
}

const releaseWrites = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { releaseWrites: () => void }).releaseWrites(),
  );

/** Makes only the games write fail, while the app data still saves, until `allowWrites`. */
async function failGameWrites(page: Page) {
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    (window as unknown as { allowWrites: () => void }).allowWrites = () => {
      IDBObjectStore.prototype.put = put;
    };
    IDBObjectStore.prototype.put = function (
      this: IDBObjectStore,
      value: unknown,
      key?: IDBValidKey,
    ) {
      if (key === "games")
        throw new DOMException("Storage is full", "QuotaExceededError");
      return put.call(this, value, key);
    };
  });
}

async function firstVisit(page: Page, withGame = false) {
  await offline(page);
  await page.goto("/");
  await seedLegacy(page, withGame);
  await page.reload();
  return page.getByRole("dialog", { name: TITLE });
}

test("on a first visit, the dialog shows Importing… until the import is saved, then closes with its toast", async ({
  page,
}) => {
  const dialog = await firstVisit(page);
  await expect(
    dialog.getByRole("button", { name: "Import missing data" }),
  ).toBeVisible();
  await holdWrites(page);
  await dialog.getByRole("button", { name: "Import missing data" }).click();

  await expect(
    dialog.getByRole("button", { name: "Importing…" }),
  ).toBeVisible();
  await page.waitForTimeout(500);
  await expect(
    dialog.getByRole("button", { name: "Importing…" }),
  ).toBeVisible();

  await releaseWrites(page);
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: "Imported 1 repertoire" }),
  ).toBeVisible();
});

test("on a first visit, a failed save keeps the dialog open with its error", async ({
  page,
}) => {
  const dialog = await firstVisit(page);
  await expect(
    dialog.getByRole("button", { name: "Import missing data" }),
  ).toBeVisible();
  await failWrites(page);
  await dialog.getByRole("button", { name: "Import missing data" }).click();

  await expect(dialog.getByRole("alert")).toHaveText(
    "Saving the imported repertoires failed. Check browser storage.",
  );
  await page.waitForTimeout(500);
  await expect(dialog.getByRole("alert")).toBeVisible();
});

// Issue #31: after a failed save, the dialog offers to save again, and never reads Up to date while the data is unsaved.
test("on a first visit, a failed save offers to try again, and the retry saves and closes the dialog", async ({
  page,
}) => {
  const dialog = await firstVisit(page, true);
  const history = dialog.getByRole("checkbox", { name: /game history/i });
  await expect(history).toBeEnabled();
  await failWrites(page);
  await dialog.getByRole("button", { name: "Import missing data" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Saving the imported repertoires failed. Check browser storage.",
  );

  await expect(dialog.getByRole("button", { name: /up to date/i })).toHaveCount(
    0,
  );
  const retry = dialog.getByRole("button", { name: "Try saving again" });
  await expect(retry).toBeEnabled();
  // The history choice is already in memory, so a retry can't change it.
  await expect(history).toBeDisabled();

  // Still failing: the error stays and so does the retry.
  await retry.click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Saving the imported repertoires failed. Check browser storage.",
  );
  await expect(retry).toBeEnabled();

  await allowWrites(page);
  await retry.click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: "Imported 1 repertoire" }),
  ).toBeVisible();
});

// Issue #38: a failed games write is a failed save too, though the app data saved.
test("on a first visit, a failed games write keeps the dialog open and offers to try again", async ({
  page,
}) => {
  const dialog = await firstVisit(page, true);
  await dialog.getByRole("checkbox", { name: /game history/i }).check();
  await failGameWrites(page);
  await dialog.getByRole("button", { name: "Import missing data" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Saving the imported repertoires failed. Check browser storage.",
  );
  const retry = dialog.getByRole("button", { name: "Try saving again" });
  await expect(retry).toBeEnabled();

  await allowWrites(page);
  await retry.click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: "Imported 1 repertoire" }),
  ).toBeVisible();
});

test("from Settings, the dialog shows Importing… until the import is saved, then closes with its toast", async ({
  page,
}) => {
  await start(page);
  // The new player must be on disk before the reload, or onboarding comes back.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const req = indexedDB.open("repertoire2-data");
            req.onsuccess = () => {
              const get = req.result
                .transaction("app")
                .objectStore("app")
                .get("data");
              get.onsuccess = () => {
                resolve(
                  (get.result as { profiles?: unknown[] } | undefined)?.profiles
                    ?.length ?? 0,
                );
                req.result.close();
              };
            };
          }),
      ),
    )
    .toBe(1);
  await seedLegacy(page);
  await page.reload();
  const dialog = page.getByRole("dialog", { name: TITLE });
  await dialog.getByRole("button", { name: "Not now" }).click();
  await expect(dialog).toHaveCount(0);
  const sidebar = page.locator(".topbar .nav .studio-nav-settings");
  if (await sidebar.isVisible()) await sidebar.click();
  else await page.locator(".topbar .topbar-settings").click();
  await page
    .getByRole("button", { name: "Find old app in this browser" })
    .click();
  // Finding the old data reads IndexedDB too, so writes are held only once the dialog is up.
  await expect(
    dialog.getByRole("button", { name: "Import missing data" }),
  ).toBeVisible();
  await holdWrites(page);
  await dialog.getByRole("button", { name: "Import missing data" }).click();

  await expect(
    dialog.getByRole("button", { name: "Importing…" }),
  ).toBeVisible();
  await page.waitForTimeout(500);
  await expect(
    dialog.getByRole("button", { name: "Importing…" }),
  ).toBeVisible();

  await releaseWrites(page);
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: "Imported 1 repertoire" }),
  ).toBeVisible();
});
