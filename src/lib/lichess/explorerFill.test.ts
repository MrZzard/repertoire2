import { describe, expect, it, vi } from "vitest";
import { keyAfter, line } from "../../test/lines";
import { keyToFen } from "../chess/chess";
import { addLine, newRepertoire } from "../repertoire/repertoire";
import { missingKeys, runFill, serialFill } from "./explorerFill";
import {
  AuthRequiredError,
  type ExplorerQuery,
  explorerCacheKey,
} from "./lichess";
import { ExplorerUnavailableError } from "./requestPacing";

const filters = { ratings: [1600, 1800], speeds: ["blitz", "rapid"] };
const nothingKnown = () => false;
const lookup = (sans: string[], f = filters): ExplorerQuery => ({
  db: "lichess",
  fen: keyToFen(keyAfter(sans)),
  ...f,
});

describe("missingKeys", { tags: ["acceptance"] }, () => {
  it("fill-in-background: with no repertoires there is nothing to look up", () => {
    expect(missingKeys([], filters, nothingKnown)).toEqual([]);
  });
  it("fill-in-background: looks up only positions where the opponent is to move and has a prepared reply, for the profile's ratings and speeds", () => {
    // White: 1.e4 e5 2.Nf3 Nc6 and 1.e4 c5 2.Nf3, where 2…? after 1.e4 c5 2.Nf3 has no reply yet.
    let rep = newRepertoire("p", "White", "white");
    rep = addLine(rep, line(["e4", "e5", "Nf3", "Nc6"]));
    rep = addLine(rep, line(["e4", "c5", "Nf3"]));

    const queries = missingKeys([rep], filters, nothingKnown);

    expect(queries).toHaveLength(2);
    expect(queries).toEqual(
      expect.arrayContaining([lookup(["e4"]), lookup(["e4", "e5", "Nf3"])]),
    );
  });
  it("fill-in-background: looks up the positions of every repertoire, a position two repertoires share once", () => {
    const open = addLine(
      newRepertoire("p", "Open", "white"),
      line(["e4", "e5", "Nf3"]),
    );
    const sicilian = addLine(
      newRepertoire("p", "Sicilian", "white"),
      line(["e4", "c5", "Nf3"]),
    );
    const indian = addLine(
      newRepertoire("p", "Indian", "black"),
      line(["d4", "Nf6"]),
    );

    const queries = missingKeys(
      [open, sicilian, indian],
      filters,
      nothingKnown,
    );

    expect(queries).toHaveLength(2);
    expect(queries).toEqual(
      expect.arrayContaining([lookup([]), lookup(["e4"])]),
    );
  });
  it("fill-in-background: looks up positions beyond the training depth and in paused repertoires", () => {
    const rep = {
      ...addLine(
        newRepertoire("p", "Ruy Lopez", "white"),
        line(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4"]),
      ),
      trainDepth: 1,
      paused: true,
    };

    const queries = missingKeys([rep], filters, nothingKnown);

    expect(queries).toHaveLength(3);
    expect(queries).toEqual(
      expect.arrayContaining([
        lookup(["e4"]),
        lookup(["e4", "e5", "Nf3"]),
        lookup(["e4", "e5", "Nf3", "Nc6", "Bb5"]),
      ]),
    );
  });
  it("fill-in-background: skips a position the device already has", () => {
    const rep = addLine(
      newRepertoire("p", "White", "white"),
      line(["e4", "e5", "Nf3", "Nc6"]),
    );
    const known = new Set([explorerCacheKey(lookup(["e4"]))]);

    expect(missingKeys([rep], filters, (k) => known.has(k))).toEqual([
      lookup(["e4", "e5", "Nf3"]),
    ]);
  });
  it("fill-in-background: a position the device has only for another rating filter counts as missing", () => {
    const rep = addLine(
      newRepertoire("p", "White", "white"),
      line(["e4", "e5"]),
    );
    const known = new Set([
      explorerCacheKey(lookup(["e4"], { ...filters, ratings: [2000] })),
    ]);

    expect(missingKeys([rep], filters, (k) => known.has(k))).toEqual([
      lookup(["e4"]),
    ]);
  });
});

describe("runFill", { tags: ["acceptance"] }, () => {
  it("fill-in-background: without a login it looks up nothing", async () => {
    const explore = vi.fn(async () => ({}));

    const outcome = await runFill({
      explore,
      token: () => null,
      queries: [lookup(["e4"])],
    });

    expect(outcome).toBe("no-token");
    expect(explore).not.toHaveBeenCalled();
  });
  it("fill-in-background: looks up every query in turn", async () => {
    const explore = vi.fn(async (_q: ExplorerQuery) => ({}));
    const queries = [lookup(["e4"]), lookup(["d4"])];

    const outcome = await runFill({ explore, token: () => "token", queries });

    expect(outcome).toBe("done");
    expect(explore.mock.calls).toEqual([[lookup(["e4"])], [lookup(["d4"])]]);
  });
  it("fill-gives-up-quietly: a lookup failing as unavailable ends the run with no further lookup", async () => {
    const explore = vi.fn(async (q: ExplorerQuery) => {
      if (q.fen === lookup(["d4"]).fen) throw new ExplorerUnavailableError();
      return {};
    });
    const queries = [lookup(["e4"]), lookup(["d4"]), lookup(["c4"])];

    const outcome = await runFill({ explore, token: () => "token", queries });

    expect(outcome).toBe("gave-up");
    expect(explore.mock.calls).toEqual([[lookup(["e4"])], [lookup(["d4"])]]);
  });
  it("fill-in-background: a lookup failing as logged out ends the run with no further lookup", async () => {
    const explore = vi.fn(async (q: ExplorerQuery) => {
      if (q.fen === lookup(["d4"]).fen) throw new AuthRequiredError();
      return {};
    });
    const queries = [lookup(["e4"]), lookup(["d4"]), lookup(["c4"])];

    const outcome = await runFill({ explore, token: () => "token", queries });

    expect(outcome).toBe("no-token");
    expect(explore.mock.calls).toEqual([[lookup(["e4"])], [lookup(["d4"])]]);
  });
  it("fill-in-background: another failure skips that position and goes on", async () => {
    const explore = vi.fn(async (q: ExplorerQuery) => {
      if (q.fen === lookup(["d4"]).fen) throw new Error("Lichess answered 400");
      return {};
    });
    const queries = [lookup(["e4"]), lookup(["d4"]), lookup(["c4"])];

    const outcome = await runFill({ explore, token: () => "token", queries });

    expect(outcome).toBe("done");
    expect(explore.mock.calls).toEqual([
      [lookup(["e4"])],
      [lookup(["d4"])],
      [lookup(["c4"])],
    ]);
  });
  it("fill-in-background: a logout during the run stops it before the next lookup", async () => {
    let token: string | null = "token";
    const explore = vi.fn(async (_q: ExplorerQuery) => {
      token = null;
      return {};
    });
    const queries = [lookup(["e4"]), lookup(["d4"])];

    const outcome = await runFill({ explore, token: () => token, queries });

    expect(outcome).toBe("no-token");
    expect(explore.mock.calls).toEqual([[lookup(["e4"])]]);
  });
});

type Outcome = "done" | "no-token" | "gave-up";

/** A runOnce whose every run waits until the test ends it. */
function controlledRuns() {
  const pending: {
    resolve: (o: Outcome) => void;
    reject: (e: unknown) => void;
  }[] = [];
  const runOnce = vi.fn(
    () =>
      new Promise<Outcome>((resolve, reject) =>
        pending.push({ resolve, reject }),
      ),
  );
  /** Ends the oldest run still going, then lets the fill go on. */
  const end = async (o: Outcome) => {
    pending.shift()?.resolve(o);
    await flush();
  };
  const fail = async (e: unknown) => {
    pending.shift()?.reject(e);
    await flush();
  };
  return { runOnce, end, fail };
}
/** Lets the promise callbacks queued so far run, with no clock. */
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe("serialFill", { tags: ["acceptance"] }, () => {
  it("fill-in-background: triggers during a run make it run exactly once more, over the state as it is then", async () => {
    const { runOnce, end } = controlledRuns();
    const fill = serialFill(runOnce);

    const done = fill();
    void fill();
    void fill();
    void fill();
    expect(runOnce).toHaveBeenCalledTimes(1);

    await end("done");
    expect(runOnce).toHaveBeenCalledTimes(2);
    await end("done");
    await done;
    expect(runOnce).toHaveBeenCalledTimes(2);
  });
  it("fill-in-background: a trigger after a run ended starts a new run", async () => {
    const { runOnce, end } = controlledRuns();
    const fill = serialFill(runOnce);

    const first = fill();
    await end("done");
    await first;
    const second = fill();
    await end("no-token");
    await second;

    expect(runOnce).toHaveBeenCalledTimes(2);
  });
  it("fill-gives-up-quietly: after a run gave up, no trigger runs it again", async () => {
    const { runOnce, end } = controlledRuns();
    const fill = serialFill(runOnce);

    const first = fill();
    void fill();
    await end("gave-up");
    await first;
    await fill();

    expect(runOnce).toHaveBeenCalledTimes(1);
  });
  it("fill-in-background: a run that throws does not block the next trigger", async () => {
    const { runOnce, fail, end } = controlledRuns();
    const fill = serialFill(runOnce);

    const failed = expect(fill()).rejects.toThrow("storage unavailable");
    await fail(new Error("storage unavailable"));
    await failed;
    const second = fill();
    await end("done");
    await second;

    expect(runOnce).toHaveBeenCalledTimes(2);
  });
});
