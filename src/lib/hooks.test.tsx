// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTimers } from "./hooks";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TRAIN-TESTS: useTimers", { tags: ["acceptance"] }, () => {
  it("TRAIN-TESTS: a timer started with later fires after its delay", () => {
    const fired = vi.fn();
    const { result } = renderHook(() => useTimers());
    act(() => result.current.later(fired, 500));
    vi.advanceTimersByTime(499);
    expect(fired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fired).toHaveBeenCalledTimes(1);
  });

  it("TRAIN-TESTS: unmounting stops every pending timer", () => {
    const fired = vi.fn();
    const { result, unmount } = renderHook(() => useTimers());
    act(() => {
      result.current.later(fired, 100);
      result.current.later(fired, 900);
    });
    unmount();
    vi.advanceTimersByTime(1000);
    expect(fired).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("TRAIN-TESTS: clear stops every pending timer, and later still works after it", () => {
    const stopped = vi.fn();
    const after = vi.fn();
    const { result } = renderHook(() => useTimers());
    act(() => {
      result.current.later(stopped, 100);
      result.current.later(stopped, 900);
      result.current.clear();
      result.current.later(after, 200);
    });
    vi.advanceTimersByTime(1000);
    expect(stopped).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledTimes(1);
  });
});
