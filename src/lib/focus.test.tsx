// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { focusOnMount } from "./focus";

afterEach(cleanup);

function Drill({ step = 1 }: { step?: number }) {
  return (
    <div>
      <button type="button">Hint</button>
      <button type="button" ref={focusOnMount}>
        Next {step}
      </button>
    </div>
  );
}

describe("focus on open", { tags: ["acceptance"] }, () => {
  it("FOCUS-ON-OPEN: the control marked for it takes focus when it appears", () => {
    render(<Drill />);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: /Next/ }),
    );
  });

  it("FOCUS-ON-OPEN: a later render leaves focus where the user put it", () => {
    const { rerender } = render(<Drill />);
    const hint = screen.getByRole("button", { name: "Hint" });
    hint.focus();
    rerender(<Drill step={2} />);
    expect(document.activeElement).toBe(hint);
  });
});
