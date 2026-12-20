import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthRequiredError,
  type ExplorerQuery,
  fetchCloudEval,
  fetchExplorer,
  onTokenChange,
  setToken,
} from "./lichess";
import { schedule } from "./requestQueue";

vi.mock("./requestQueue", () => ({
  schedule: vi.fn((request: () => Promise<Response>) => request()),
}));

// Each test asks for its own position, since answers are cached in memory.
const query = (fen: string): ExplorerQuery => ({
  db: "lichess",
  fen,
  ratings: [1600],
  speeds: ["blitz"],
});

beforeEach(() => {
  vi.stubGlobal("localStorage", {
    getItem: () => "token",
    setItem: () => {},
    removeItem: () => {},
  });
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(
        JSON.stringify({
          white: 1,
          draws: 0,
          black: 0,
          moves: [],
          depth: 30,
          knodes: 1,
          pvs: [],
        }),
      ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(schedule).mockClear();
});

describe("Lichess lookups", { tags: ["acceptance"] }, () => {
  it("fetch-through-schedule: fetchExplorer sends through schedule as 'now' by default", async () => {
    const result = await fetchExplorer(query("8/8/8/8/8/8/8/K6k w - - 0 1"));

    expect(result.white).toBe(1);
    expect(schedule).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      "now",
    );
  });
  it("fetch-through-schedule: fetchExplorer sends through schedule as 'background' when asked", async () => {
    const result = await fetchExplorer(
      query("8/8/8/8/8/8/8/K5k1 w - - 0 1"),
      "background",
    );

    expect(result.white).toBe(1);
    expect(schedule).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      "background",
    );
  });
  it("token-read-when-sent: fetchExplorer sends the token held when the request leaves the queue", async () => {
    let token = "old";
    vi.stubGlobal("localStorage", {
      getItem: () => token,
      setItem: () => {},
      removeItem: () => {},
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ white: 1, draws: 0, black: 0, moves: [] }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(schedule).mockImplementationOnce((request) => {
      token = "new";
      return request();
    });

    await fetchExplorer(query("8/8/8/8/8/8/8/K3k3 w - - 0 1"));

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(expect.any(String), {
      headers: { Authorization: "Bearer new" },
    });
  });
  it("token-read-when-sent: fetchExplorer fails as logged out when the token is gone by the time the request leaves the queue", async () => {
    let token: string | null = "token";
    vi.stubGlobal("localStorage", {
      getItem: () => token,
      setItem: () => {},
      removeItem: () => {},
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ white: 1, draws: 0, black: 0, moves: [] }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(schedule).mockImplementationOnce((request) => {
      token = null;
      return request();
    });

    await expect(
      fetchExplorer(query("8/8/8/8/8/8/8/K2k4 w - - 0 1")),
    ).rejects.toBeInstanceOf(AuthRequiredError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("fetch-through-schedule: fetchCloudEval sends through schedule as 'now'", async () => {
    const result = await fetchCloudEval("8/8/8/8/8/8/8/K4k2 w - - 0 1");

    expect(result?.depth).toBe(30);
    expect(schedule).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      "now",
    );
  });
});

describe("token changes", { tags: ["acceptance"] }, () => {
  it("fill-in-background: a login, a pasted token and a logout reach onTokenChange until it unsubscribes", () => {
    const listener = vi.fn();
    const unsubscribe = onTokenChange(listener);

    setToken("pasted", "player");
    setToken(null);
    unsubscribe();
    setToken("later");

    expect(listener.mock.calls).toEqual([["pasted"], [null]]);
  });
});
