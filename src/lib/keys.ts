/** Keyboard helpers for controls that are not native buttons: tab lists, charts and the tree's SVG nodes. */

/** Whether a key presses a button: Enter or Space. */
export const isPress = (key: string) => key === "Enter" || key === " ";

/** The tab an arrow, Home or End moves to in a tab list, skipping disabled tabs and wrapping at the ends; null for
 *  any other key. `enabled` holds one entry per tab. */
export function rovingIndex(
  key: string,
  current: number,
  enabled: readonly boolean[],
): number | null {
  const n = enabled.length;
  const from = (start: number, step: number) => {
    for (let k = 0; k < n; k++) {
      const i = (((start + step * k) % n) + n) % n;
      if (enabled[i]) return i;
    }
    return null;
  };
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return from(current + 1, 1);
    case "ArrowLeft":
    case "ArrowUp":
      return from(current - 1, -1);
    case "Home":
      return from(0, 1);
    case "End":
      return from(n - 1, -1);
    default:
      return null;
  }
}

/** The point an arrow, Home or End moves to on a chart of points 0…max; null for any other key. With no point picked
 *  yet, every key starts at the first. */
export function stepIndex(
  key: string,
  current: number | null,
  max: number,
): number | null {
  const clamp = (i: number) => Math.max(0, Math.min(max, i));
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return current === null ? 0 : clamp(current + 1);
    case "ArrowLeft":
    case "ArrowDown":
      return current === null ? 0 : clamp(current - 1);
    case "Home":
      return 0;
    case "End":
      return max;
    default:
      return null;
  }
}
