// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { START_KEY } from "../chess/chess";
import { fetchExplorer } from "../lichess/lichess";
import { useExplorer, useKey, useTimers } from "./hooks";

vi.mock("../lichess/lichess", async (original) => ({
  ...(await original<typeof import("../lichess/lichess")>()),
  fetchExplorer: vi.fn(() => new Promise(() => {})),
}));

beforeEach(() => {
  vi.mocked(fetchExplorer).mockClear();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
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

// #56: recorded before the hooks' effects changed.
describe("BEHAVIOUR-KEPT: useExplorer", { tags: ["acceptance"] }, () => {
  const ask = (ratings: number[], speeds: string[]) =>
    renderHook((p) => useExplorer(START_KEY, "lichess", p.ratings, p.speeds), {
      initialProps: { ratings, speeds },
    });

  it("BEHAVIOUR-KEPT: asks once for the position and filter, after a short pause", () => {
    ask([1600, 1800], ["blitz"]);
    vi.advanceTimersByTime(149);
    expect(fetchExplorer).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fetchExplorer).toHaveBeenCalledTimes(1);
    expect(fetchExplorer).toHaveBeenCalledWith(
      expect.objectContaining({
        db: "lichess",
        ratings: [1600, 1800],
        speeds: ["blitz"],
      }),
    );
  });

  it("BEHAVIOUR-KEPT: new lists with the same values ask nothing again; a changed filter asks again", () => {
    const { rerender } = ask([1600, 1800], ["blitz"]);
    vi.advanceTimersByTime(200);
    rerender({ ratings: [1600, 1800], speeds: ["blitz"] });
    vi.advanceTimersByTime(200);
    expect(fetchExplorer).toHaveBeenCalledTimes(1);
    rerender({ ratings: [2000], speeds: ["blitz", "rapid"] });
    vi.advanceTimersByTime(200);
    expect(fetchExplorer).toHaveBeenCalledTimes(2);
    expect(fetchExplorer).toHaveBeenLastCalledWith(
      expect.objectContaining({ ratings: [2000], speeds: ["blitz", "rapid"] }),
    );
  });
});

let seen: number[] = [];
function Counter({ step }: { step: number }) {
  useKey(
    (e) => {
      if (e.key === "ArrowRight") seen.push(step);
    },
    [step],
  );
  return (
    <>
      <input aria-label="field" />
      <dialog open>
        <button type="button">in dialog</button>
      </dialog>
    </>
  );
}

describe("BEHAVIOUR-KEPT: useKey", { tags: ["acceptance"] }, () => {
  beforeEach(() => {
    seen = [];
  });

  it("BEHAVIOUR-KEPT: a key calls the handler with the latest values", () => {
    const { rerender } = render(<Counter step={1} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    rerender(<Counter step={2} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(seen).toEqual([1, 2]);
  });

  it("BEHAVIOUR-KEPT: keys typed in a field or pressed in a dialog are skipped, and none after unmounting", () => {
    const { getByLabelText, getByText, unmount } = render(<Counter step={1} />);
    fireEvent.keyDown(getByLabelText("field"), { key: "ArrowRight" });
    fireEvent.keyDown(getByText("in dialog"), { key: "ArrowRight" });
    unmount();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(seen).toEqual([]);
  });
});
