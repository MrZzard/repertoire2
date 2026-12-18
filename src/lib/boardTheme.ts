// Board colours: Lichess' brown (the default), the boards of Rookahead (https://github.com/rookahead/rookahead,
// src/components/Board.tsx, GPL-3.0-or-later, like this app), and a few of Lichess' own pictures of wood, marble and
// leather (public/boards, AGPL-3.0-or-later, see the README there). Chosen in Settings, remembered per device. A plain
// board is two square colours drawn as a small SVG; a picture board is the image itself. Either way behind every board
// in the app, with the coordinates and the last move's tint to match.
import { useSyncExternalStore } from "react";
import { mix, readableOn } from "./contrast";

export interface BoardTheme {
  label: string;
  light: string;
  dark: string;
  /** The last move's squares, where the usual green-yellow would not show well. */
  lastMove?: string;
  /** A picture of the whole board (in public/boards), instead of the two colours. */
  image?: string;
  /** A picture's light and dark squares, each the average of all 32 sampled from the picture. */
  squares?: { light: string; dark: string };
}

export const BOARD_THEMES = {
  studio: {
    label: "Warm Studio · Sage",
    light: "#f0ead8",
    dark: "#9ead88",
    lastMove: "rgba(221, 183, 91, 0.48)",
  },
  brown: { label: "Brown", light: "#f0d9b5", dark: "#b58863" },
  green: { label: "Green", light: "#ebecd0", dark: "#739552" },
  blue: { label: "Blue", light: "#dee3e6", dark: "#8ca2ad" },
  slate: {
    label: "Slate",
    light: "#c9cfd8",
    dark: "#6b7a8f",
    lastMove: "rgba(255, 214, 102, 0.55)",
  },
  graphite: {
    label: "Graphite",
    light: "#d9dce1",
    dark: "#8e96a1",
    lastMove: "rgba(255, 214, 102, 0.55)",
  },
  iris: {
    label: "Iris",
    light: "#d3cff3",
    dark: "#7d70dc",
    lastMove: "rgba(238, 150, 232, 0.62)",
  },
  // Lichess' boards; `light` and `dark` are its coordinate colours for them.
  wood: {
    label: "Wood",
    light: "#caaf7d",
    dark: "#7b5330",
    image: "wood4.jpg",
    squares: { light: "#c4a46f", dark: "#7f5533" },
  },
  maple: {
    label: "Maple",
    light: "#e8ceab",
    dark: "#bc7944",
    image: "maple.jpg",
    squares: { light: "#dfbe92", dark: "#b97642" },
  },
  marble: {
    label: "Marble",
    light: "#93ab91",
    dark: "#4f644e",
    image: "marble.jpg",
    squares: { light: "#839984", dark: "#647b64" },
  },
  blueMarble: {
    label: "Blue marble",
    light: "#eae6dd",
    dark: "#7c7f87",
    image: "blue-marble.jpg",
    squares: { light: "#e5e1d7", dark: "#959daa" },
  },
  leather: {
    label: "Leather",
    light: "#d1d1c9",
    dark: "#c28e16",
    image: "leather.jpg",
    squares: { light: "#cecec6", dark: "#bf8b12" },
  },
  olive: {
    label: "Olive",
    light: "#b8b19f",
    dark: "#6d6655",
    image: "olive.jpg",
    squares: { light: "#ada694", dark: "#837b68" },
  },
  icc: {
    label: "ICC",
    light: "#ececec",
    dark: "#c1c18e",
    image: "ic.png",
    squares: { light: "#ececec", dark: "#c1c18e" },
  },
} satisfies Record<string, BoardTheme>;

export type BoardThemeName = keyof typeof BOARD_THEMES;

const KEY = "repertoire2-board-theme";

export function boardThemeName(): BoardThemeName {
  try {
    const v = localStorage.getItem(KEY);
    return v && v in BOARD_THEMES ? (v as BoardThemeName) : "studio";
  } catch {
    return "studio";
  }
}

/** The 8×8 squares as an SVG background. */
export function boardImage(light: string, dark: string): string {
  let rects = "";
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++)
      if ((r + f) % 2 === 1)
        rects += `<rect x="${f}" y="${r}" width="1" height="1"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges"><rect width="8" height="8" fill="${light}"/><g fill="${dark}">${rects}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** The CSS background of a board: its picture, or its two colours. */
export function boardBackground(t: BoardTheme): string {
  return t.image
    ? `url("${import.meta.env.BASE_URL}boards/${t.image}")`
    : boardImage(t.light, t.dark);
}

/** The colours of a board's light and dark squares. */
export function squareColors(t: BoardTheme): { light: string; dark: string } {
  return t.squares ?? { light: t.light, dark: t.dark };
}

// Contrast the coordinates need on their own square. A picture's squares vary around their average, so it gets a margin.
const COORD_CONTRAST = 3;
const PICTURE_COORD_CONTRAST = 3.5;

/**
 * The coordinates' colours on the light and on the dark squares. Each starts from the board's own look, then is
 * shaded only as far as it needs to read on its square: a plain board's labels are its dark square colour, lightly
 * darkened on the light squares and deeply on the dark ones; a picture board's, as on Lichess, are the colour of the
 * other kind of square.
 */
export function coordColors(t: BoardTheme): {
  onLight: string;
  onDark: string;
} {
  const squares = squareColors(t);
  const min = t.image ? PICTURE_COORD_CONTRAST : COORD_CONTRAST;
  const [onLight, onDark] = t.image
    ? [t.dark, t.light]
    : [mix(t.dark, "#000000", 0.1), mix(t.dark, "#000000", 0.55)];
  return {
    onLight: readableOn(onLight, squares.light, min),
    onDark: readableOn(onDark, squares.dark, min),
  };
}

const listeners = new Set<() => void>();

/** Puts the chosen board on every board of the app (the default brown board is chessground's own; its coordinates are ours). */
export function applyBoardTheme(name: BoardThemeName = boardThemeName()) {
  if (typeof document === "undefined") return;
  let el = document.getElementById("board-theme") as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = "board-theme";
    document.head.appendChild(el);
  }
  const t: BoardTheme = BOARD_THEMES[name];
  const coords = coordColors(t);
  const board =
    name === "brown"
      ? ""
      : t.image
        ? `cg-board { background-color: ${t.dark}; background-image: ${boardBackground(t)}; background-size: 100% 100%; }
.cg-wrap coords:is(.ranks, .files) coord { text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6); }`
        : `cg-board { background-color: ${t.light}; background-image: ${boardImage(t.light, t.dark)}; }`;
  el.textContent = `${board}
.cg-wrap coords:is(.ranks, .files) coord.coord-light { color: ${coords.onLight}; }
.cg-wrap coords:is(.ranks, .files) coord.coord-dark { color: ${coords.onDark}; }
${t.lastMove ? `cg-board square.last-move { background-color: ${t.lastMove}; }` : ""}`;
}

export function setBoardTheme(name: BoardThemeName) {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    /* ignore */
  }
  applyBoardTheme(name);
  for (const l of listeners) l();
}

export function useBoardTheme(): BoardThemeName {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    boardThemeName,
    () => "studio",
  );
}
