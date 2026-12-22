import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchLichessGames, type LichessGameJson } from "./lichessGames";

const game = (id: string, moves = "e4 e5"): LichessGameJson => ({
  id,
  status: "resign",
  winner: "white",
  players: { white: {}, black: {} },
  moves,
});

/** A response whose body arrives in these chunks, as a slow download does. */
function streamed(chunks: string[]): Response {
  const bytes = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(bytes.encode(c));
      controller.close();
    },
  });
  return new Response(body, { status: 200 });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("downloading a player's games", () => {
  it("reads games whose lines are split across chunks, the last one without a newline", async () => {
    const text = [game("a"), game("b"), game("c")]
      .map((g) => JSON.stringify(g))
      .join("\n");
    // Cut mid-line, at a newline, and inside the last line.
    const cuts = [10, text.indexOf("\n") + 1, text.length - 5];
    const chunks = [0, ...cuts].map((from, i) =>
      text.slice(from, [...cuts, text.length][i]),
    );
    vi.stubGlobal("fetch", async () => streamed(chunks));
    const progress: number[] = [];
    const res = await fetchLichessGames({
      username: "someone",
      onProgress: (n) => progress.push(n),
    });
    expect(res.games.map((g) => g.sourceId)).toEqual([
      "lichess:a",
      "lichess:b",
      "lichess:c",
    ]);
    expect(progress).toEqual([1, 2, 3]);
  });

  it("skips blank and broken lines, and counts games it leaves out by reason", async () => {
    const lines = [
      JSON.stringify(game("a")),
      "",
      "{not json",
      JSON.stringify(game("short", "e4")),
      JSON.stringify(game("b")),
      "",
    ];
    vi.stubGlobal("fetch", async () => streamed([lines.join("\n")]));
    const res = await fetchLichessGames({ username: "someone" });
    expect(res.games.map((g) => g.sourceId)).toEqual([
      "lichess:a",
      "lichess:b",
    ]);
    expect(res.skipped).toHaveLength(1);
    expect(res.skipped[0].n).toBe(1);
  });

  it("decodes a character split across two chunks", async () => {
    const text = JSON.stringify({ ...game("a"), opening: { name: "Réti" } });
    const bytes = new TextEncoder().encode(text);
    const cut = bytes.indexOf(0xc3) + 1; // inside the two bytes of "é"
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut));
        controller.enqueue(bytes.slice(cut));
        controller.close();
      },
    });
    vi.stubGlobal("fetch", async () => new Response(body, { status: 200 }));
    const res = await fetchLichessGames({ username: "someone" });
    expect(res.games[0].opening).toBe("Réti");
  });
});
