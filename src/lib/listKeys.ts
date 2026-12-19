/** React keys for a list of texts that can repeat (free notes, generated sentences): a text keys by itself, and each
 *  repeat by the text and its count, joined by a NUL no text holds, so no two keys in the list are equal. */
export function keyedTexts(texts: readonly string[]) {
  const seen = new Map<string, number>();
  return texts.map((text) => {
    const n = (seen.get(text) ?? 0) + 1;
    seen.set(text, n);
    return { key: n === 1 ? text : `${text}\u0000${n}`, text };
  });
}
