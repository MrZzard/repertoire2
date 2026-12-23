// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { START_KEY } from "../chess/chess";
import { t } from "../i18n/i18n";
import { maiaPredict, removeMaia } from "./maia";

/** A Maia worker that loads at once and answers every position with flat odds. */
class FakeMaiaWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  postMessage(msg: { type: string; id?: number }) {
    queueMicrotask(() => {
      if (msg.type === "load") this.onmessage?.({ data: { type: "ready" } });
      else if (msg.type === "run")
        this.onmessage?.({
          data: {
            type: "result",
            id: msg.id,
            move: new Float32Array(4352).buffer,
            value: new Float32Array(3).buffer,
          },
        });
    });
  }
  terminate() {}
}

beforeEach(() => vi.stubGlobal("Worker", FakeMaiaWorker));
afterEach(async () => {
  await removeMaia();
  vi.unstubAllGlobals();
});

describe("maiaPredict", () => {
  it("KEPT: gives every legal move of the position its share of the worker's odds", async () => {
    const r = await maiaPredict(START_KEY, 1500, 1500);
    expect(r.moves).toHaveLength(20);
    expect(r.moves[0].p).toBeCloseTo(1 / 20);
    expect(r.whiteWin).toBeCloseTo(0.5);
  });

  it("BUG-FOUND: Maia removed while a prediction waits for it to load rejects with Maia's stopped message", async () => {
    await maiaPredict(START_KEY, 1500, 1500);
    const prediction = maiaPredict(START_KEY, 1500, 1500);
    void removeMaia();
    await expect(prediction).rejects.toThrow(
      t("ms.maiaStopped", { detail: "" }),
    );
  });
});
