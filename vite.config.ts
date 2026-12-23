import { readdirSync, readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import { type Lang, textsIn } from "./src/lib/i18n/messages/all.ts";

// The PNG icons that index.html and public/manifest.webmanifest name, each rendered from the laurel-knight SVG at its
// size. The build makes them, so the SVG stays their one source and every machine gets the same files.
const icons: Record<string, number> = {
  "favicon-32-v4.png": 32,
  "apple-touch-icon-v4.png": 180,
  "icon-192-v4.png": 192,
  "icon-512-v4.png": 512,
  "icon-maskable-512-v4.png": 512,
};
const knight = readFileSync(
  new URL("./public/brand-knight.svg", import.meta.url),
);
const renderIcon = (size: number) =>
  new Resvg(knight, { fitTo: { mode: "width", value: size } }).render().asPng();

// `base: './'` keeps every asset path relative, so the build works both on
// GitHub Pages (https://<user>.github.io/chess/) and from any other folder.
// Shown on the About page, so a bug report can say which version it is about.
const commit = (process.env.GITHUB_SHA ?? "").slice(0, 7) || "local";
const built = new Date().toISOString().slice(0, 10);
// The version people see ("What's new", About): package.json's version, raised by hand with each notable release.
const version = (
  JSON.parse(
    readFileSync(new URL("./package.json", import.meta.url), "utf8"),
  ) as { version: string }
).version;

const TEXTS = "virtual:app/texts-";

export default defineConfig({
  base: "./",
  define: {
    __APP_COMMIT__: JSON.stringify(commit),
    __BUILD_DATE__: JSON.stringify(built),
    __APP_VERSION__: JSON.stringify(version),
  },
  plugins: [
    react(),
    // The app's texts, one module per language (virtual:app/texts-es), so a visit downloads only the language it shows
    // (src/lib/i18n/i18n.ts). Their source keeps the languages side by side (src/lib/i18n/messages/).
    {
      name: "texts-per-language",
      resolveId: (id) => (id.startsWith(TEXTS) ? `\0${id}` : undefined),
      load: (id) =>
        id.startsWith(`\0${TEXTS}`)
          ? `export default ${JSON.stringify(textsIn(id.slice(TEXTS.length + 1) as Lang))}`
          : undefined,
    },
    // version.json lets an open tab notice that a newer version was published (see src/lib/device/version.ts).
    {
      name: "version-file",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "version.json",
          source: JSON.stringify({ commit, built }),
        });
      },
    },
    {
      name: "png-icons",
      // `npm run dev` serves them too, rendered on request.
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const size =
            icons[(req.url ?? "").split("?")[0].split("/").pop() ?? ""];
          if (!size) return next();
          res.setHeader("Content-Type", "image/png");
          res.end(renderIcon(size));
        });
      },
      generateBundle() {
        for (const [fileName, size] of Object.entries(icons))
          this.emitFile({ type: "asset", fileName, source: renderIcon(size) });
      },
    },
    // The service worker (pwa/sw.js), with a cache of its own for every build, so a new version replaces the old one.
    {
      name: "service-worker",
      generateBundle(_options, bundle) {
        const build = `${commit}-${Date.now().toString(36)}`;
        // Saved at once when the service worker is installed, so even the first visit can start offline next time: the
        // app's own scripts and styles and its sounds. The big engine files (Maia's runtime, Stockfish) are saved the
        // first time they are used.
        const sounds = readdirSync(
          new URL("./public/sounds/sfx", import.meta.url),
        ).map((f) => `sounds/sfx/${f}`);
        const precache = [
          ...Object.keys(bundle).filter(
            (f) => f.startsWith("assets/") && !f.endsWith(".wasm"),
          ),
          ...sounds,
        ];
        let source = readFileSync(
          new URL("./pwa/sw.js", import.meta.url),
          "utf8",
        );
        // The list replaces the whole string "__PRECACHE__", in either quote style (the formatter may change it). A
        // placeholder that is not found fails the build: the worker would otherwise save nothing for offline use.
        const fill = (placeholder: RegExp, value: string) => {
          if (!placeholder.test(source))
            throw new Error(`pwa/sw.js has no ${placeholder}`);
          source = source.replace(placeholder, value);
        };
        fill(/__BUILD__/, build);
        fill(
          /(["'])__PRECACHE__\1/,
          precache.map((f) => JSON.stringify(`./${f}`)).join(", "),
        );
        this.emitFile({ type: "asset", fileName: "sw.js", source });
      },
    },
  ],
  test: {
    environment: "node",
    // Unit tests are *.test.ts(x), wherever they are. Browser tests are *.spec.ts and run with Playwright, not here,
    // which also leaves out the Playwright scripts in local folders such as .visual/ and .work/.
    include: ["**/*.test.{ts,tsx}"],
    setupFiles: ["src/lib/i18n/i18n.testSetup.ts"],
    exclude: [...configDefaults.exclude, "e2e/**", ".work/**"],
    // Tests that cite an acceptance criterion carry this tag, so `--tags-filter=acceptance` runs exactly those.
    tags: [
      { name: "acceptance", description: "Cites an acceptance criterion" },
      // Medium tests use the disk or start processes on this machine, which takes longer than the default timeout.
      {
        name: "medium",
        description: "Uses the disk or a local process",
        timeout: 30_000,
      },
    ],
  },
});
