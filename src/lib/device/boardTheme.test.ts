import { describe, expect, it } from "vitest";
import {
  BOARD_THEMES,
  boardImage,
  coordColors,
  squareColors,
} from "./boardTheme";
import { contrast } from "./contrast";

// The coordinates are drawn on the squares themselves, so each must stand out from its own square.
describe.each(Object.keys(BOARD_THEMES) as (keyof typeof BOARD_THEMES)[])(
  "%s board coordinates",
  (name) => {
    const theme = BOARD_THEMES[name];
    const squares = squareColors(theme);
    const coords = coordColors(theme);

    it("read at 3:1 or more on the light squares", () => {
      expect(contrast(coords.onLight, squares.light)).toBeGreaterThanOrEqual(3);
    });

    it("read at 3:1 or more on the dark squares", () => {
      expect(contrast(coords.onDark, squares.dark)).toBeGreaterThanOrEqual(3);
    });
  },
);

describe("Warm Studio board theme", () => {
  it("provides a distinct ivory and sage board", () => {
    expect(BOARD_THEMES.studio.light).toBe("#f0ead8");
    expect(BOARD_THEMES.studio.dark).toBe("#9ead88");
    expect(
      boardImage(BOARD_THEMES.studio.light, BOARD_THEMES.studio.dark),
    ).toContain("data:image/svg+xml");
  });
  it("keeps all previous board options", () => {
    expect(BOARD_THEMES.brown).toBeDefined();
    expect(BOARD_THEMES.green).toBeDefined();
    expect(BOARD_THEMES.wood).toBeDefined();
  });
});
