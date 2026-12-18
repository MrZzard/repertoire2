// WCAG contrast between two colours, and shading a colour until it reads on another one.
// Colours are #rrggbb strings.

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio, from 1 (same colour) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `hex` mixed towards `target` by `amount` (0–1). */
export function mix(hex: string, target: string, amount: number): string {
  const from = channels(hex);
  const to = channels(target);
  return `#${from
    .map((v, i) =>
      Math.round(v + (to[i] - v) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * `color` shaded towards black or white, in small steps, until it reaches `min` contrast on `background`:
 * the least change that makes it readable, so it keeps its tint. A colour that already reads is returned as it is.
 * It shades towards black when `color` is darker than the background and towards white when lighter, and the
 * other way only when that direction cannot reach `min`.
 */
export function readableOn(
  color: string,
  background: string,
  min: number,
): string {
  if (contrast(color, background) >= min) return color;
  const darker = luminance(color) <= luminance(background);
  for (const target of darker
    ? ["#000000", "#ffffff"]
    : ["#ffffff", "#000000"]) {
    for (let step = 1; step <= 50; step++) {
      const shaded = mix(color, target, step / 50);
      if (contrast(shaded, background) >= min) return shaded;
    }
  }
  return contrast("#000000", background) >= contrast("#ffffff", background)
    ? "#000000"
    : "#ffffff";
}
