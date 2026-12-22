import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));

/** Biome's findings for the rules over the paths (the whole repo as Biome's config covers it by default), one `file:line rule` each. */
function findings(rules: string[], paths = ["."]): string[] {
  let out: string;
  try {
    out = execFileSync(
      "node",
      [
        "node_modules/@biomejs/biome/bin/biome",
        "lint",
        ...rules.map((r) => `--only=${r}`),
        "--reporter=github",
        "--max-diagnostics=none",
        ...paths,
      ],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch (e) {
    // Biome exits 1 when it finds anything; the findings are still on stdout. Any other failure (no Biome) is thrown.
    const failed = e as { status?: number; stdout: string };
    if (failed.status !== 1) throw e;
    out = failed.stdout;
  }
  // Every `::` line counts: a finding, or anything else Biome reports (a bad option, a file it can't parse), which
  // would otherwise pass as "nothing found".
  return out
    .split("\n")
    .filter((l) => l.startsWith("::"))
    .map((l) => {
      const m = l.match(/^::\w+ title=(\S+?),file=(\S+?),line=(\d+)/);
      return m ? `${m[2].replace(root, "")}:${m[3]} ${m[1]}` : l;
    });
}

// Issue #57: every control can be reached with Tab and pressed from the keyboard, and says what it is. Biome's
// interaction rules find the controls that can't: a span or div with only a click handler, an `href="#"` link that acts
// as a button, a role imitated by hand where a native element exists.
describe("keyboard access", () => {
  it("leaves no control that only a mouse can use", () => {
    expect(
      findings(
        [
          "a11y/noStaticElementInteractions",
          "a11y/noNoninteractiveElementInteractions",
          "a11y/useKeyWithClickEvents",
          "a11y/useFocusableInteractive",
          "a11y/useSemanticElements",
          "a11y/useValidAnchor",
        ],
        ["src"],
      ),
    ).toEqual([]);
  }, 30_000);
});

// Issue #58: what a screen reader announces. A label is read with its field, a name is read on an element whose role
// carries one, a chart says what it shows, and focus and list rows keep their place without `autoFocus` or index keys.
describe("screen reader names", () => {
  it("LABELS: every label is tied to its control, or names its group of choices", {
    tags: ["acceptance"],
    timeout: 30_000,
  }, () => {
    expect(findings(["a11y/noLabelWithoutControl"])).toEqual([]);
  });
  it("ARIA-NAMES: every aria-label sits on an element whose role reads it", {
    tags: ["acceptance"],
    timeout: 30_000,
  }, () => {
    expect(findings(["a11y/useAriaPropsSupportedByRole"])).toEqual([]);
  });
  it("CHART-TITLES: every chart has a title, and decorative graphics are hidden", {
    tags: ["acceptance"],
    timeout: 30_000,
  }, () => {
    expect(findings(["a11y/noSvgWithoutTitle"])).toEqual([]);
  });
  it("FOCUS-ON-OPEN: no control takes focus through autoFocus", {
    tags: ["acceptance"],
    timeout: 30_000,
  }, () => {
    expect(findings(["a11y/noAutofocus"])).toEqual([]);
  });
  it("STABLE-KEYS: no list is keyed by its index", {
    tags: ["acceptance"],
    timeout: 30_000,
  }, () => {
    expect(findings(["suspicious/noArrayIndexKey"])).toEqual([]);
  });
  it("LINT-ZERO: Biome's accessibility rules and noArrayIndexKey find nothing in the repo", {
    tags: ["acceptance"],
    timeout: 30_000,
  }, () => {
    expect(findings(["a11y", "suspicious/noArrayIndexKey"])).toEqual([]);
  });
});
