import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "../lib/device/contrast";

// Text colours against the surfaces they sit on, read from the theme tokens in tokens.css (WCAG 1.4.3: 4.5:1 for
// normal text). Guards against a token tweak quietly pushing text below the line again.

const srcDir = new URL("../styles/", import.meta.url);
const tokenCss = readFileSync(new URL("tokens.css", srcDir), "utf8");
const styles = readFileSync(new URL("styles.css", srcDir), "utf8");
const css = readdirSync(srcDir)
  .filter((f) => f.endsWith(".css"))
  .map((f) => [f, readFileSync(new URL(f, srcDir), "utf8")] as const);

/** The body of the `:root[data-theme="<theme>"] { … }` block in tokens.css. */
function block(theme: "light" | "dark"): string {
  const match = tokenCss.match(
    new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`),
  );
  if (!match) throw new Error(`no ${theme} block in tokens.css`);
  return match[1];
}

/** The hex colour tokens of a theme, by name without the leading dashes. */
function tokens(theme: "light" | "dark"): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, name, value] of block(theme).matchAll(
    /--([\w-]+):\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\s*;/g,
  )) {
    out[name] =
      `#${value.length === 3 ? [...value].map((c) => c + c).join("") : value}`;
  }
  return out;
}

const names = (theme: "light" | "dark") =>
  [...block(theme).matchAll(/--([\w-]+):/g)].map((m) => m[1]);

describe("one token set", () => {
  it("every light token has a dark twin, and the other way round", () => {
    expect(names("dark").sort()).toEqual(names("light").sort());
  });

  it("only tokens.css defines theme tokens", () => {
    for (const [file, text] of css) {
      if (file === "tokens.css") continue;
      expect(text, file).not.toMatch(
        /:root(\[data-theme=[^\]]*\])?\s*\{[^}]*--[\w-]+:\s*(#|rgba?\()/,
      );
    }
  });
});

const surfaces = [
  "bg",
  "surface",
  "surface-2",
  "surface-3",
  "accent-soft",
  "mine-soft",
  "opp-soft",
  "gap-soft",
  "due-soft",
];

describe.each(["light", "dark"] as const)("%s theme text contrast", (theme) => {
  const t = tokens(theme);

  it.each(["text", "muted"])("--%s reads at 4.5:1 on every surface", (text) => {
    for (const surface of surfaces) {
      expect(
        contrast(t[text], t[surface]),
        `--${text} on --${surface}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(["accent", "mine", "gap", "due"])(
    "--on-%s reads at 4.5:1 on its fill",
    (fill) => {
      expect(contrast(t[`on-${fill}`], t[fill])).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(["accent", "mine", "opp", "gap", "due"])(
    "--%s text reads at 4.5:1 on its own soft tint and on the surfaces",
    (c) => {
      for (const surface of [`${c}-soft`, "bg", "surface", "surface-2"]) {
        expect(
          contrast(t[c], t[surface]),
          `--${c} on --${surface}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});

describe("--faint", () => {
  it("is never a text colour: it is for borders, dividers and dots", () => {
    for (const [file, text] of css)
      expect(text, file).not.toMatch(/(^|[\s;{])color:\s*var\(--faint\)/);
  });

  it("does not fill the SVG text of the tree and the charts", () => {
    for (const selector of [
      ".tree-svg .size-label",
      ".tree-svg .ply-label",
      ".trend .axis",
    ]) {
      const rule = styles.match(
        new RegExp(`${selector.replace(/\./g, "\\.")}\\s*\\{([^}]*)\\}`),
      );
      expect(rule?.[1], selector).not.toMatch(/fill:\s*var\(--faint\)/);
    }
  });
});
