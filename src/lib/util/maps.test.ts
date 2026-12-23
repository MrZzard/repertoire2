import { describe, expect, it, vi } from "vitest";
import { getOrCreate } from "./maps";

describe("getOrCreate", () => {
  it("makes, stores and returns the value for a missing key", () => {
    const m = new Map<string, number[]>();
    const v = getOrCreate(m, "a", () => [1]);
    expect(v).toEqual([1]);
    expect(m.get("a")).toBe(v);
  });

  it("returns the stored value without making a new one", () => {
    const m = new Map([["a", 1]]);
    const make = vi.fn(() => 2);
    expect(getOrCreate(m, "a", make)).toBe(1);
    expect(make).not.toHaveBeenCalled();
  });

  it("keeps a stored falsy value", () => {
    const m = new Map([["a", 0]]);
    expect(getOrCreate(m, "a", () => 5)).toBe(0);
  });

  it("works with a WeakMap", () => {
    const key = {};
    const m = new WeakMap<object, string>();
    expect(getOrCreate(m, key, () => "x")).toBe("x");
    expect(getOrCreate(m, key, () => "y")).toBe("x");
  });
});
