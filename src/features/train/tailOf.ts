import { formatLine } from "../../lib/chess/chess";

/** The last moves of a line ("… 7.Bb3 d6 8.c3"), so it fits on one line and the panel keeps its height. */
export function tailOf(sans: readonly string[], keep = 8): string {
  const start = Math.max(0, sans.length - keep);
  return (start ? "… " : "") + formatLine(sans.slice(start), start);
}
