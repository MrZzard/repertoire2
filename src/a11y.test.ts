import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Issue #57: every control can be reached with Tab and pressed from the keyboard, and says what it is. Biome's
// interaction rules find the controls that can't: a span or div with only a click handler, an `href="#"` link that acts
// as a button, a role imitated by hand where a native element exists.
const RULES = [
  "a11y/noStaticElementInteractions",
  "a11y/noNoninteractiveElementInteractions",
  "a11y/useKeyWithClickEvents",
  "a11y/useFocusableInteractive",
  "a11y/useSemanticElements",
  "a11y/useValidAnchor",
];

const root = fileURLToPath(new URL("..", import.meta.url));

/** Biome's findings for the rules, one `file:line rule` each. */
function findings(): string[] {
  let out: string;
  try {
    out = execFileSync(
      "node",
      [
        "node_modules/@biomejs/biome/bin/biome",
        "lint",
        ...RULES.map((r) => `--only=${r}`),
        "--reporter=github",
        "--max-diagnostics=none",
        "src",
      ],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch (e) {
    // Biome exits 1 when it finds anything; the findings are still on stdout. Any other failure (no Biome) is thrown.
    const failed = e as { status?: number; stdout: string };
    if (failed.status !== 1) throw e;
    out = failed.stdout;
  }
  const found = [
    ...out.matchAll(/^::\w+ title=(\S+?),file=(\S+?),line=(\d+)/gm),
  ].map(([, rule, file, line]) => `${file.replace(root, "")}:${line} ${rule}`);
  // Anything else Biome prints (a bad option, a file it can't parse) would otherwise pass as "nothing found".
  const other = out
    .split("\n")
    .filter((l) => l.startsWith("::") && !/title=lint\/a11y\//.test(l));
  return [...found, ...other];
}

describe("keyboard access", () => {
  it("leaves no control that only a mouse can use", () => {
    expect(findings()).toEqual([]);
  }, 30_000);
});
