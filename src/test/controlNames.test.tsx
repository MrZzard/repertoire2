import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlayView } from "../features/play/PlayView";
import { SettingsView } from "../features/settings/SettingsView";
import { TreeView } from "../features/tree/TreeView";
import { setLang } from "../lib/i18n/i18n";
import { addLine, newRepertoire } from "../lib/repertoire/repertoire";
import { type AppData, EMPTY_DATA, useApp } from "../lib/storage/store";
import { syncCards } from "../lib/training/srs";
import { line } from "./lines";

// Issue #2: every form control has an accessible name that says what it sets (WCAG 1.3.1, 4.1.2). Where a visible
// label is shown, the name comes from that label, linked to the control (so clicking the label focuses it).

// A build without a built-in Google client ID shows a field to paste one.
vi.mock("../lib/storage/drive", async (original) => ({
  ...(await original<typeof import("../lib/storage/drive")>()),
  googleClientId: () => "",
}));

interface Control {
  tag: string;
  html: string;
  /** The accessible name a browser computes from aria-label or a linked label; placeholders don't count. */
  name: string;
}

const decode = (s: string) =>
  s
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
const attr = (attrs: string, key: string) =>
  attrs.match(new RegExp(`\\s${key}="([^"]*)"`))?.[1];

/** The text fields, number fields, sliders and dropdowns in rendered markup, each with its accessible name. */
function controls(html: string): Control[] {
  const labels: { for?: string; text: string }[] = [];
  const found: (Omit<Control, "name"> & {
    id?: string;
    aria?: string;
    label?: number;
  })[] = [];
  let open: number | undefined;
  let inSelect = false;
  for (const m of html.matchAll(/<(\/?)([a-z]+)([^>]*)>|([^<]+)/g)) {
    const [whole, close, tag, attrs = "", text] = m;
    if (text !== undefined) {
      if (open !== undefined && !inSelect) labels[open].text += decode(text);
      continue;
    }
    if (tag === "label") {
      if (close) open = undefined;
      else {
        labels.push({ for: attr(attrs, "for"), text: "" });
        open = labels.length - 1;
      }
      continue;
    }
    if (tag === "select") inSelect = !close;
    if (close || !["input", "select", "textarea"].includes(tag)) continue;
    const type = attr(attrs, "type") ?? "text";
    if (
      tag === "input" &&
      (/\shidden=/.test(attrs) ||
        ["hidden", "file", "checkbox", "radio", "submit", "button"].includes(
          type,
        ))
    )
      continue;
    found.push({
      tag,
      html: whole,
      id: attr(attrs, "id"),
      aria: attr(attrs, "aria-label"),
      label: open,
    });
  }
  return found.map(({ tag, html, id, aria, label }) => {
    const linked =
      labels.find((l) => id && l.for === id) ??
      (label !== undefined ? labels[label] : undefined);
    return {
      tag,
      html,
      name: (aria !== undefined ? decode(aria) : (linked?.text ?? ""))
        .replace(/\s+/g, " ")
        .trim(),
    };
  });
}

const render = (view: FunctionComponent) =>
  controls(renderToStaticMarkup(createElement(view)));
const names = (cs: Control[]) => cs.map((c) => c.name);
const unnamed = (cs: Control[]) => cs.filter((c) => !c.name).map((c) => c.html);

const profile = {
  id: "p",
  name: "Tester",
  color: "#888",
  ratings: [],
  speeds: [],
  updatedAt: 1,
} as unknown as AppData["profiles"][number];
const rep = () =>
  syncCards(
    addLine(
      newRepertoire("p", "Open games", "white"),
      line(["e4", "e5", "Nf3", "Nc6"]),
    ),
  );

beforeEach(async () => {
  await setLang("en-GB");
  const r = rep();
  // Server rendering reads a zustand store's initial state, so the data goes there.
  Object.assign(useApp.getInitialState(), {
    data: {
      ...EMPTY_DATA,
      profiles: [profile],
      repertoires: [r],
      activeProfileId: "p",
      activeRepId: r.id,
    },
  });
});

describe("form controls have accessible names", () => {
  it("Settings: player name, own rating, Lichess username, PGN names, API token and Google client ID", () => {
    const cs = render(SettingsView);
    expect(unnamed(cs)).toEqual([]);
    expect(names(cs)).toEqual(
      expect.arrayContaining([
        "Player name",
        expect.stringMatching(/^Own rating/),
        expect.stringMatching(/^Lichess username/),
        expect.stringMatching(/^Your names in PGN files/),
        "Or: paste a personal API token",
        expect.stringMatching(/^Client ID/),
      ]),
    );
  });

  it("Play: the opponent strength slider is named by its visible label", () => {
    const cs = render(PlayView);
    expect(unnamed(cs)).toEqual([]);
    expect(names(cs)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Opponent strength: \d+ \(.+\)$/),
      ]),
    );
  });

  it("Tree: the highlight dropdown is named", () => {
    // The tree measures move text on a canvas; without one it estimates the width.
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => null }),
    });
    const cs = render(TreeView);
    vi.unstubAllGlobals();
    expect(unnamed(cs)).toEqual([]);
    expect(names(cs)).toContain("Highlight lines");
  });
});
