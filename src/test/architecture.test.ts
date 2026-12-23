import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The import rules of src/ (docs/architecture/modules.md): files never import each other in a circle, and imports go
// one way, main → app → features → ui → lib → data. Each check runs first on small invented import lists, so it is
// known to catch a break, then on the real src/.

/** One import, as paths relative to src/: `from` imports `to`. */
type Import = { from: string; to: string };

/** Every import from the code files under `srcDir` other than tests, as paths relative to it. Only files are listed,
 * so an import of a directory names no file. */
function importsIn(srcDir: string): Import[] {
  const files = readdirSync(srcDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(srcDir, join(entry.parentPath, entry.name)).split(sep).join("/"),
    );
  return importsOf(files, (file) => readFileSync(join(srcDir, file), "utf8"));
}

/** A code file, the only kind that takes part in the checks. */
const isCode = (file: string) => /\.tsx?$/.test(file);

/** Every import from the code files among `files` other than tests, `read` giving a file's source. Each import is
 * resolved against `files`: one that names a code file is kept, one that names another file (a stylesheet, an asset
 * such as `openings.tsv?raw`) is left out, and one that names no file throws, so a path the reader got wrong cannot
 * hide an import from the checks. */
function importsOf(files: string[], read: (file: string) => string): Import[] {
  const known = new Set(files);
  return files
    .filter((file) => isCode(file) && !isTest(file))
    .flatMap((from) =>
      relativeImports(read(from)).flatMap((path) => {
        const [target, query] = posix
          .join(posix.dirname(from), path)
          .split("?");
        const to = [target, `${target}.ts`, `${target}.tsx`].find(
          (file) => isCode(file) && known.has(file),
        );
        if (to && query === undefined) return [{ from, to }];
        if (known.has(target)) return [];
        throw new Error(`${from} imports ${path}, which names no file`);
      }),
    );
}

/** The relative paths a file's source imports from: `import … from`, `import type`, `export … from`, a bare
 * `import "…"`, and `import("…")` in a type or a lazy load. Packages are left out. */
function relativeImports(source: string): string[] {
  return [
    ...source.matchAll(/\b(?:from|import)\s*\(?\s*["'](\.[^"']*)["']/g),
  ].map((match) => match[1]);
}

/** A test file, which both checks leave out: tests may reach anything they test. */
const isTest = (file: string) => /\.test\.tsx?$/.test(file);

/** The imports the checks judge: those between files that are not tests. */
const judged = (imports: Import[]) =>
  imports.filter(({ from, to }) => !isTest(from) && !isTest(to));

/** One message per circle of imports, naming its files and the import that closes it. */
function circles(imports: Import[]): string[] {
  const next = new Map<string, string[]>();
  for (const { from, to } of judged(imports))
    next.set(from, [...(next.get(from) ?? []), to]);
  return knots(next).map((knot) => {
    const path = shortestCircle(knot[0], next, new Set(knot));
    return `${path.join(" → ")}: look at the import of ${path[0]} in ${path.at(-2)}`;
  });
}

/** The layers in the order imports go: a file may import its own layer and those after it. */
const layers = ["main", "app", "features", "ui", "lib", "data"];
const layerOrder = layers.join(" → ");

/** The place of a file's layer in `layers`, or undefined for a file outside the chain (styles/, test/, globals.d.ts),
 * whose imports the layer check does not judge. */
function layerOf(file: string): number | undefined {
  const layer = file === "main.tsx" ? "main" : file.split("/")[0];
  const at = layers.indexOf(layer);
  return at < 0 ? undefined : at;
}

/** One message per import that goes against the layers. */
function layerBreaks(imports: Import[]): string[] {
  return judged(imports)
    .filter(({ from, to }) => {
      const [a, b] = [layerOf(from), layerOf(to)];
      return a !== undefined && b !== undefined && b < a;
    })
    .map(({ from, to }) => `${from} imports ${to}, against ${layerOrder}`);
}

/** The groups of files that reach each other through imports (Tarjan's strongly connected components) and so form at
 * least one circle, each sorted, lowest file first. */
function knots(next: Map<string, string[]>): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const found: string[][] = [];
  const visit = (file: string) => {
    index.set(file, index.size);
    low.set(file, index.get(file) as number);
    stack.push(file);
    for (const to of next.get(file) ?? []) {
      if (!index.has(to)) visit(to);
      if (stack.includes(to))
        low.set(file, Math.min(low.get(file) as number, low.get(to) as number));
    }
    if (low.get(file) !== index.get(file)) return;
    const knot = stack.splice(stack.indexOf(file));
    if (knot.length > 1 || next.get(file)?.includes(file))
      found.push(knot.sort());
  };
  for (const file of [...next.keys()].sort()) if (!index.has(file)) visit(file);
  return found.sort((a, b) => a[0].localeCompare(b[0]));
}

/** The shortest way from `start` back to itself, through files of its knot, as the files in order, `start` at both
 * ends. */
function shortestCircle(
  start: string,
  next: Map<string, string[]>,
  knot: Set<string>,
): string[] {
  const cameFrom = new Map<string, string>();
  const queue = [start];
  while (queue.length > 0) {
    const file = queue.shift() as string;
    for (const to of [...(next.get(file) ?? [])].sort()) {
      if (to === start) {
        const path = [file];
        while (path[0] !== start) path.unshift(cameFrom.get(path[0]) as string);
        return [...path, start];
      }
      if (knot.has(to) && !cameFrom.has(to)) {
        cameFrom.set(to, file);
        queue.push(to);
      }
    }
  }
  return [start, start];
}

describe("cycle-check: files never import each other in a circle", {
  tags: ["acceptance"],
}, () => {
  it("cycle-check: reports a circle with its files and the import that closes it", () => {
    const found = circles([
      { from: "features/a/A.tsx", to: "features/b/B.tsx" },
      { from: "features/b/B.tsx", to: "features/c/C.tsx" },
      { from: "features/c/C.tsx", to: "features/a/A.tsx" },
      { from: "features/a/A.tsx", to: "lib/x.ts" },
    ]);
    expect(found).toEqual([
      "features/a/A.tsx → features/b/B.tsx → features/c/C.tsx → features/a/A.tsx: look at the import of features/a/A.tsx in features/c/C.tsx",
    ]);
  });

  it("cycle-check: passes imports with no circle, a file reached two ways included", () => {
    const found = circles([
      { from: "features/a/A.tsx", to: "features/b/B.tsx" },
      { from: "features/a/A.tsx", to: "lib/x.ts" },
      { from: "features/b/B.tsx", to: "lib/x.ts" },
    ]);
    expect(found).toEqual([]);
  });
});

describe("layer-check: imports go main → app → features → ui → lib → data", {
  tags: ["acceptance"],
}, () => {
  it("layer-check: reports an import against the layers, naming the file and the import", () => {
    const found = layerBreaks([
      { from: "lib/storage/store.ts", to: "ui/Board.tsx" },
      { from: "data/openings.ts", to: "main.tsx" },
      { from: "ui/Board.tsx", to: "lib/chess/chess.ts" },
    ]);
    expect(found).toEqual([
      "lib/storage/store.ts imports ui/Board.tsx, against main → app → features → ui → lib → data",
      "data/openings.ts imports main.tsx, against main → app → features → ui → lib → data",
    ]);
  });

  it("layer-check: passes downward, same-layer and outside-the-chain imports", () => {
    const found = layerBreaks([
      { from: "main.tsx", to: "app/App.tsx" },
      { from: "main.tsx", to: "styles/styles.css" },
      { from: "app/App.tsx", to: "data/openings.ts" },
      { from: "features/games/GamesView.tsx", to: "features/train/Deck.tsx" },
      { from: "lib/storage/store.ts", to: "lib/training/today.ts" },
      { from: "test/lines.ts", to: "features/train/TrainView.tsx" },
      { from: "lib/chess/chess.ts", to: "test/defined.ts" },
    ]);
    expect(found).toEqual([]);
  });
});

it("tests-excluded: imports from and to test files are judged by neither check", {
  tags: ["acceptance"],
}, () => {
  const imports = [
    { from: "lib/chess/chess.test.ts", to: "features/train/TrainView.tsx" },
    { from: "features/train/TrainView.tsx", to: "lib/chess/chess.test.ts" },
    { from: "ui/Board.test.tsx", to: "app/App.tsx" },
  ];
  expect([...circles(imports), ...layerBreaks(imports)]).toEqual([]);
});
it("cycle-check: reads static, type-only, re-export, import() and dotted imports, and ignores packages", {
  tags: ["acceptance"],
}, () => {
  const source = `
import { useState } from "react";
import { a, type B } from "../lib/a";
import type { C } from "./c";
import "./setup";
import "../styles/styles.css";
import table from "../../data/openings.tsv?raw";
import { g } from "./g.ts";
import { w } from "./maia.worker";
import {
  h1,
  h2,
} from "./h";
export { type D, d } from "./d";
type E = import("../lib/e").E;
const F = lazy(() => import("../features/f/F"));
`;
  expect(relativeImports(source)).toEqual([
    "../lib/a",
    "./c",
    "./setup",
    "../styles/styles.css",
    "../../data/openings.tsv?raw",
    "./g.ts",
    "./maia.worker",
    "./h",
    "./d",
    "../lib/e",
    "../features/f/F",
  ]);
});
describe("cycle-check: each import is resolved against the files", {
  tags: ["acceptance"],
}, () => {
  const sources: Record<string, string> = {
    "lib/engine/maia.ts": `
import { w } from "./maia.worker";
import "../../styles/s.css";
import table from "../../data/o.tsv?raw";
`,
    "lib/engine/maia.worker.ts": "",
    "styles/s.css": "",
    "data/o.tsv": "",
  };
  const read = (file: string) => sources[file];

  it("cycle-check: reads a dotted code import and leaves out stylesheets and assets", () => {
    expect(importsOf(Object.keys(sources), read)).toEqual([
      { from: "lib/engine/maia.ts", to: "lib/engine/maia.worker.ts" },
    ]);
  });

  it("cycle-check: reports a circle made only of type-only imports", () => {
    const types: Record<string, string> = {
      "lib/a.ts": `import type { B } from "./b";`,
      "lib/b.ts": `import type { A } from "./a";`,
    };
    const found = circles(importsOf(Object.keys(types), (f) => types[f]));
    expect(found).toEqual([
      "lib/a.ts → lib/b.ts → lib/a.ts: look at the import of lib/a.ts in lib/b.ts",
    ]);
  });

  it.each(["./gone", "./gone.css", "./gone.tsv?raw"])(
    "cycle-check: an import of %s, which names no file, throws",
    (path) => {
      const files = [...Object.keys(sources), "lib/a.ts"];
      const withGone = (file: string) =>
        file === "lib/a.ts" ? `import x from "${path}";` : read(file);
      expect(() => importsOf(files, withGone)).toThrow(
        `lib/a.ts imports ${path}, which names no file`,
      );
    },
  );

  it("cycle-check: an import of a directory names no file and throws", {
    tags: ["medium"],
  }, () => {
    const root = mkdtempSync(join(tmpdir(), "imports-"));
    try {
      mkdirSync(join(root, "dir"));
      writeFileSync(join(root, "a.ts"), `import "./dir";`);
      writeFileSync(join(root, "dir", "b.ts"), "");
      expect(() => importsIn(root)).toThrow(
        "a.ts imports ./dir, which names no file",
      );
    } finally {
      rmSync(root, { recursive: true });
    }
  });
});

describe("real-src-passes: src/ keeps both rules", {
  tags: ["acceptance"],
}, () => {
  const imports = importsIn(fileURLToPath(new URL("../", import.meta.url)));

  it("real-src-passes: src/ has no circle", () => {
    expect(circles(imports)).toEqual([]);
  });

  it("real-src-passes: src/ has no import against the layers", () => {
    expect(layerBreaks(imports)).toEqual([]);
  });
});
