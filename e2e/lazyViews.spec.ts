// Each view's code loads when the view is first opened, not up front (#7): what the first load fetches, the loading
// state while a view's code arrives, and every view opening on a later visit with the network off.
import { expect, type Page, test } from "@playwright/test";
import { defined } from "../src/test/defined";
import { allowWrites, failWrites, offline, start } from "./helpers";

const REP = "1. e4 {The main move} e5 2. Nf3 Nc6 *";

type View = { title: string; view: string; chunk?: string };
type SplitView = View & { chunk: string };
// The views split from the first load: the nav title that opens each, its view, and the module its code chunk is named after.
const HEAVY: SplitView[] = [
  { title: "Build", view: "build", chunk: "BuildView" },
  { title: "Tree", view: "tree", chunk: "TreeView" },
  { title: "Play", view: "play", chunk: "PlayView" },
  { title: "Skills", view: "skills", chunk: "SkillsView" },
  { title: "Games", view: "games", chunk: "GamesView" },
  { title: "Check", view: "audit", chunk: "AuditView" },
  { title: "Settings", view: "settings", chunk: "SettingsView" },
];
const ABOUT: SplitView = { title: "About", view: "about", chunk: "AboutView" };
const FIRST_LOAD: View[] = [
  { title: "Home", view: "home" },
  { title: "Train", view: "train" },
];
const EVERY = [...FIRST_LOAD, ...HEAVY, ABOUT];

/** The paths of the scripts the page fetches from now on. */
function scripts(page: Page) {
  const paths: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "script") paths.push(new URL(r.url()).pathname);
  });
  return paths;
}
const chunkUrl = (chunk: string) => new RegExp(`/assets/${chunk}-[^/]*\\.js$`);
const fetched = (paths: string[], chunk: string) =>
  paths.some((p) => chunkUrl(chunk).test(p));

async function open(page: Page, v: View) {
  if (v === ABOUT)
    await page.getByRole("link", { name: "About" }).first().click();
  else await page.locator(`button[title="${v.title}"]:visible`).first().click();
}

/** The view shows its own content: not the loading state, and not the error screen a failed load would give. */
async function opened(page: Page, v: View) {
  if (v === ABOUT) await expect(page.locator("main h1")).toBeVisible();
  else if (v.view === "home")
    await expect(page.locator(".rep-card")).toBeVisible();
  else await expect(page.locator(`.studio-workspace-${v.view}`)).toBeVisible();
  await expect(page.locator(".view-loading")).toHaveCount(0);
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
}

const view = (name: string) =>
  defined(
    HEAVY.find((v) => v.view === name),
    `a split view named ${name}`,
  );
const notLoaded = (page: Page) =>
  page.getByRole("heading", { name: "This screen did not load" });

/** Makes a code file fail to arrive, as when the connection drops or a deploy has replaced it, until the returned
 *  function is called. */
async function lose(page: Page, chunk: string) {
  await page.route(chunkUrl(chunk), (route) => route.abort());
  return () => page.unroute(chunkUrl(chunk));
}

test.describe("served from the network", () => {
  // Without the service worker, every script the page needs is a request the test sees and can hold back.
  test.use({ serviceWorkers: "block" });

  test("OPEN: every view opens, one after another", async ({ page }) => {
    await start(page, { name: "Open games", pgn: REP });
    for (const v of EVERY) {
      await open(page, v);
      await opened(page, v);
    }
  });

  test("LAZY: each split view's code arrives when the view is first opened, not in the first load", async ({
    page,
  }) => {
    // A new repertoire opens in Build, so the first load is the next visit, which starts on the Overview.
    await start(page, { name: "Open games", pgn: REP });
    await expect(page.locator(".save-indicator")).toContainText("Saved");
    const paths = scripts(page);
    await page.reload();
    await opened(page, FIRST_LOAD[0]);
    for (const v of [...HEAVY, ABOUT])
      expect(fetched(paths, v.chunk), `${v.chunk} in the first load`).toBe(
        false,
      );
    // One view's code can bring another's along (Tree uses a value from Build), so each is checked once it is open.
    for (const v of [...HEAVY, ABOUT]) {
      await open(page, v);
      await opened(page, v);
      expect(fetched(paths, v.chunk), v.chunk).toBe(true);
    }
  });

  test("LAZY: Overview and Train open with no code chunk of their own", async ({
    page,
  }) => {
    const paths = scripts(page);
    await start(page, { name: "Open games", pgn: REP });
    for (const v of FIRST_LOAD) {
      await open(page, v);
      await opened(page, v);
    }
    expect(fetched(paths, "HomeView")).toBe(false);
    expect(fetched(paths, "TrainView")).toBe(false);
  });

  test("SIZE: the first load brings only the language in use, and another language's texts arrive when it is picked", async ({
    page,
  }) => {
    const paths = scripts(page);
    await start(page);
    expect(fetched(paths, "texts-en-GB")).toBe(true);
    for (const other of ["en-US", "es", "nl"])
      expect(fetched(paths, `texts-${other}`), other).toBe(false);

    await open(page, view("settings"));
    await page.locator("#studio-settings-language select").selectOption("es");
    await expect(page.locator("#studio-settings-language h2")).toHaveText(
      "Idioma",
    );
    expect(fetched(paths, "texts-es")).toBe(true);

    // The next visit starts in the picked language, without the one the browser asks for.
    const next = scripts(page);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(
      page.locator('button[title="Ajustes"]:visible').first(),
    ).toBeVisible();
    expect(fetched(next, "texts-en-GB")).toBe(false);
  });

  test("WAIT: a loading state stands in the view's place until its code arrives", async ({
    page,
  }) => {
    await start(page);
    const settings = view("settings");
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/assets\/SettingsView-[^/]*\.js$/, async (route) => {
      await held;
      await route.continue();
    });
    await open(page, settings);
    const loading = page.locator("main .view-loading");
    await expect(loading).toBeVisible();
    await expect(loading).toHaveAttribute("role", "status");
    await expect(loading).toContainText("Loading…");
    release();
    await opened(page, settings);
  });

  test("START: without its language file the app says it could not start, and Reload tries again", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await offline(page);
    const restore = await lose(page, "texts-en-GB");
    await page.goto("/");
    const message = page.getByRole("alert");
    await expect(message).toContainText("Repertoire 2 could not start");
    expect(errors).toEqual([]);

    await restore();
    await message.getByRole("button", { name: "Reload" }).click();
    await expect(
      page.getByRole("button", { name: "Get started" }),
    ).toBeVisible();
  });

  test("GONE: a view whose code did not load says so in its place, and the other views keep working", async ({
    page,
  }) => {
    await start(page);
    await lose(page, "SettingsView");
    await open(page, view("settings"));
    await expect(notLoaded(page)).toBeVisible();
    await expect(page.locator("main pre")).toHaveCount(0);

    await open(page, view("games"));
    await opened(page, view("games"));
    await expect(notLoaded(page)).toHaveCount(0);
  });

  test("GONE: Reload saves first, and stays when saving fails", async ({
    page,
  }) => {
    await start(page);
    await open(page, view("settings"));
    await failWrites(page);
    await page.getByRole("button", { name: "Player", exact: true }).click();
    await expect(page.locator(".profile-pill")).toHaveCount(2);
    const restore = await lose(page, "GamesView");
    await open(page, view("games"));
    const reload = page.locator("main").getByRole("button", { name: "Reload" });
    await reload.click();
    await expect(page.locator(".toast")).toContainText(
      "Could not save on this device",
    );
    await expect(notLoaded(page)).toBeVisible();

    await allowWrites(page);
    await restore();
    await reload.click();
    await expect(notLoaded(page)).toHaveCount(0);
    await expect(page.locator(".profile-pill")).toHaveCount(2);
    await open(page, view("games"));
    await opened(page, view("games"));
  });

  test("GONE: the About page of a first visit says so too, with a way back to the start", async ({
    page,
  }) => {
    await offline(page);
    await page.goto("/");
    await lose(page, "AboutView");
    await open(page, ABOUT);
    await expect(notLoaded(page)).toBeVisible();
    await page.getByRole("button", { name: "Back to overview" }).click();
    await expect(
      page.getByRole("button", { name: "Get started" }),
    ).toBeVisible();
  });

  test("GONE: a view that crashes while rendering still shows the error details", async ({
    page,
  }) => {
    await start(page);
    await page.route(chunkUrl("SettingsView"), (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: "export function SettingsView() { throw new Error('Broken on purpose'); }",
      }),
    );
    await open(page, view("settings"));
    await expect(
      page.getByRole("heading", { name: "Something went wrong" }),
    ).toBeVisible();
    await expect(page.locator("main pre")).toContainText(
      "Error: Broken on purpose",
    );
    await expect(notLoaded(page)).toHaveCount(0);
  });

  test("TEXTS: a language that does not arrive leaves the current one, with a clear message", async ({
    page,
  }) => {
    await start(page);
    await open(page, view("settings"));
    await lose(page, "texts-es");
    const language = page.locator("#studio-settings-language");
    await language.locator("select").selectOption("es");
    await expect(page.locator(".toast")).toContainText(
      "Español could not be loaded",
    );
    await expect(language.locator("h2")).toHaveText("Language");
    await expect(language.locator("select")).toHaveValue("en-GB");
  });
});

test("OFFLINE: after one online visit, every view opens with the network off", async ({
  page,
  context,
}) => {
  await start(page, { name: "Open games", pgn: REP });
  await expect(page.locator(".save-indicator")).toContainText("Saved");
  // The service worker controls the page once it has installed, which saves every chunk of the app.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // Playwright's offline mode leaves the service worker's own requests on the network, so a chunk missing from its
  // cache would still arrive below: the cache is checked first, for every split view, none of which this visit opened
  // but Build.
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const key of await caches.keys())
      for (const req of await (await caches.open(key)).keys())
        urls.push(req.url);
    return urls.map((u) => new URL(u).pathname);
  });
  for (const v of [...HEAVY, ABOUT])
    expect(fetched(cached, v.chunk), `${v.chunk} saved for offline`).toBe(true);
  for (const l of ["en-GB", "en-US", "es", "nl"])
    expect(fetched(cached, `texts-${l}`), `${l} saved for offline`).toBe(true);
  await context.setOffline(true);
  await page.reload();
  for (const v of EVERY) {
    await open(page, v);
    await opened(page, v);
  }
});
