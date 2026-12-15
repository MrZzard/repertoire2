import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast } from './contrast';

// Text colours against the surfaces they sit on, read from the theme tokens in styles.css (WCAG 1.4.3: 4.5:1 for
// normal text). Guards against a token tweak quietly pushing text below the line again.

const srcDir = new URL('../', import.meta.url);
const styles = readFileSync(new URL('styles.css', srcDir), 'utf8');

/** The custom properties of every `:root[data-theme="<theme>"] { … }` block, later blocks winning. */
function tokens(theme: 'light' | 'dark'): Record<string, string> {
  const out: Record<string, string> = {};
  const block = new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`, 'g');
  for (const [, body] of styles.matchAll(block)) {
    for (const [, name, value] of body.matchAll(/--([\w-]+):\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\s*;/g)) {
      out[name] = `#${value.length === 3 ? [...value].map((c) => c + c).join('') : value}`;
    }
  }
  return out;
}

const surfaces = ['bg', 'surface', 'surface-2', 'surface-3', 'accent-soft', 'mine-soft', 'opp-soft', 'gap-soft', 'due-soft'];

describe.each(['light', 'dark'] as const)('%s theme text contrast', (theme) => {
  const t = tokens(theme);

  it.each(['text', 'muted'])('--%s reads at 4.5:1 on every surface', (text) => {
    for (const surface of surfaces) {
      expect(contrast(t[text], t[surface]), `--${text} on --${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('--on-accent reads at 4.5:1 on the accent', () => {
    expect(contrast(t['on-accent'], t.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('--on-due reads at 4.5:1 on the due colour', () => {
    expect(contrast(t['on-due'], t.due)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['accent', 'mine', 'opp', 'gap', 'due'])('--%s text reads at 4.5:1 on its own soft tint and on the surfaces', (c) => {
    for (const surface of [`${c}-soft`, 'bg', 'surface', 'surface-2']) {
      expect(contrast(t[c], t[surface]), `--${c} on --${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('--faint', () => {
  const css = readdirSync(srcDir)
    .filter((f) => f.endsWith('.css'))
    .map((f) => [f, readFileSync(new URL(f, srcDir), 'utf8')] as const);

  it('is never a text colour: it is for borders, dividers and dots', () => {
    for (const [file, text] of css) expect(text, file).not.toMatch(/(^|[\s;{])color:\s*var\(--faint\)/);
  });

  it('does not fill the SVG text of the tree and the charts', () => {
    for (const selector of ['.tree-svg .size-label', '.tree-svg .ply-label', '.trend .axis']) {
      const rule = styles.match(new RegExp(`${selector.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`));
      expect(rule?.[1], selector).not.toMatch(/fill:\s*var\(--faint\)/);
    }
  });
});
