import { expect, type Page, test } from "@playwright/test";
import { go, start } from "./helpers";

// Issue #19: Escape and a click on the backdrop do what an import dialog's own cancel button does at that moment.
// While it works, that is stopping the work (Lichess) or nothing (Repertoire 1), never closing the dialog on it.

const dismissals: { name: string; run: (page: Page) => Promise<void> }[] = [
  { name: "Escape", run: (page) => page.keyboard.press("Escape") },
  { name: "a backdrop click", run: (page) => page.mouse.click(3, 3) },
];

for (const { name, run } of dismissals) {
  test(`${name} stops a Lichess download and keeps the dialog open`, async ({
    page,
  }) => {
    await start(page);
    // Lichess answers nothing until the request is aborted, so the download stays in progress.
    let aborted = false;
    await page.route(/lichess\.org\/api\/games\/user\//, () => {});
    page.on("requestfailed", (req) => {
      if (/lichess\.org\/api\/games\/user\//.test(req.url())) aborted = true;
    });
    await go(page, "Games");
    await page
      .getByRole("button", { name: /Add (your first )?games/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog", { name: "Add your games" });
    await dialog.getByPlaceholder("e.g. DrNykterstein").fill("someone");
    await dialog.getByRole("button", { name: "Fetch games" }).click();
    await expect(dialog.getByText(/Downloading…/)).toBeVisible();

    await run(page);

    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeVisible();
    await expect(dialog.getByText(/Downloading…/)).toHaveCount(0);
    await expect(dialog).toBeVisible();
    expect(aborted).toBe(true);
  });

  test(`${name} leaves a Repertoire 1 import open while it runs`, async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(async () => {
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
      const game = {
        id: "legacy-player|abc",
        profileId: "legacy-player",
        source: "pgn",
        white: "Old player",
        black: "Someone",
        myColor: "white",
        result: "1-0",
        playedAt: 1700000000000,
        moves: ["e4", "e5"],
        addedAt: 1700000000000,
      };
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("app", "readwrite");
        tx.objectStore("app").put(data, "data");
        tx.objectStore("app").put({ version: 1, games: [game] }, "games");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    });
    await page.reload();
    // The first import brings the repertoire in, and with it the app's main screen (e2e/importDialogStays.spec.ts).
    const dialog = page.getByRole("dialog", {
      name: "Move your Repertoire 1 studies?",
    });
    await dialog.getByRole("button", { name: "Import missing data" }).click();
    await expect(dialog).toHaveCount(0);
    // A second import, of the game history alone, from Settings.
    const sidebar = page.locator(".topbar .nav .studio-nav-settings");
    if (await sidebar.isVisible()) await sidebar.click();
    else await page.locator(".topbar .topbar-settings").click();
    await page
      .getByRole("button", { name: "Find old app in this browser" })
      .click();
    await dialog
      .getByRole("checkbox", { name: /Also import game history/ })
      .check();
    // Hold every IndexedDB write that starts from here, so the import stays in progress until released.
    await page.evaluate(() => {
      const held: (() => void)[] = [];
      (window as unknown as { releaseWrites: () => void }).releaseWrites =
        () => {
          for (const f of held.splice(0)) f();
        };
      Object.defineProperty(IDBTransaction.prototype, "oncomplete", {
        configurable: true,
        set(fn: (e: Event) => void) {
          held.push(() => fn.call(this, new Event("complete")));
        },
      });
    });
    await dialog.getByRole("button", { name: "Import missing data" }).click();
    await expect(
      dialog.getByRole("button", { name: "Importing…" }),
    ).toBeVisible();

    await run(page);

    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Importing…" }),
    ).toBeVisible();
    await page.evaluate(() =>
      (window as unknown as { releaseWrites: () => void }).releaseWrites(),
    );
    await expect(dialog).toHaveCount(0);
  });
}
