import { describe, expect, it } from "vitest";
import { keyedTexts } from "./listKeys";

describe("keyedTexts", () => {
  it("STABLE-KEYS: keys a text by itself, and a repeat of it by its count", () => {
    expect(keyedTexts(["Castle.", "Push.", "Castle.", "Castle."])).toEqual([
      { key: "Castle.", text: "Castle." },
      { key: "Push.", text: "Push." },
      { key: "Castle.\u0000" + "2", text: "Castle." },
      { key: "Castle.\u0000" + "3", text: "Castle." },
    ]);
  });
  it("STABLE-KEYS: a repeat's key never equals another text's", () => {
    const keys = keyedTexts(["a", "a#2", "a", "a2"]).map((x) => x.key);
    expect(new Set(keys).size).toBe(4);
  });
});
