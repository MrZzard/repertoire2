// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepStorage, useStorageState } from "./persist";

const storage = {
  persisted: vi.fn(async () => false),
  persist: vi.fn(async () => true),
  estimate: vi.fn(async () => ({ usage: 100 })),
};

beforeEach(() => {
  storage.persisted.mockClear().mockResolvedValue(false);
  storage.persist.mockClear();
  storage.estimate.mockClear().mockResolvedValue({ usage: 100 });
  Object.defineProperty(navigator, "storage", {
    value: storage,
    configurable: true,
  });
});

afterEach(cleanup);

/** Lets the hook's pending reads settle. */
const settle = () => act(async () => {});

describe("BEHAVIOUR-KEPT: useStorageState", { tags: ["acceptance"] }, () => {
  it("BEHAVIOUR-KEPT: reads the storage state on mount", async () => {
    const { result } = renderHook(() => useStorageState());
    await settle();
    expect(result.current[0]).toEqual({
      persisted: false,
      usage: 100,
      asks: false,
    });
  });

  it("BEHAVIOUR-KEPT: refresh reads the storage state again", async () => {
    const { result } = renderHook(() => useStorageState());
    await settle();
    storage.estimate.mockResolvedValue({ usage: 250 });
    act(() => result.current[1]());
    await settle();
    expect(result.current[0].usage).toBe(250);
  });

  it("BEHAVIOUR-KEPT: asking for lasting storage reads the state again", async () => {
    const { result } = renderHook(() => useStorageState());
    await settle();
    storage.persisted
      .mockResolvedValueOnce(false) // keepStorage's own check
      .mockResolvedValue(true);
    await act(() => keepStorage(false));
    await settle();
    expect(result.current[0].persisted).toBe(true);
  });

  it("BEHAVIOUR-KEPT: an unmounted hook is no longer told of changes", async () => {
    const { unmount } = renderHook(() => useStorageState());
    await settle();
    unmount();
    storage.persisted.mockClear();
    storage.persisted.mockResolvedValue(false);
    await keepStorage(false);
    await settle();
    expect(storage.persisted).toHaveBeenCalledTimes(1); // keepStorage's own check only
  });
});
