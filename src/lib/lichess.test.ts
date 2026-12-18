import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchCloudEval, fetchExplorer, type ExplorerQuery } from './lichess';
import { schedule } from './requestQueue';

vi.mock('./requestQueue', () => ({ schedule: vi.fn((request: () => Promise<Response>) => request()) }));

// Each test asks for its own position, since answers are cached in memory.
const query = (fen: string): ExplorerQuery => ({ db: 'lichess', fen, ratings: [1600], speeds: ['blitz'] });

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => 'token', setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ white: 1, draws: 0, black: 0, moves: [], depth: 30, knodes: 1, pvs: [] })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(schedule).mockClear();
});

describe('Lichess lookups', { tags: ['acceptance'] }, () => {
  it("fetch-through-schedule: fetchExplorer sends through schedule as 'now' by default", async () => {
    const result = await fetchExplorer(query('8/8/8/8/8/8/8/K6k w - - 0 1'));

    expect(result.white).toBe(1);
    expect(schedule).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 'now');
  });
  it("fetch-through-schedule: fetchExplorer sends through schedule as 'background' when asked", async () => {
    const result = await fetchExplorer(query('8/8/8/8/8/8/8/K5k1 w - - 0 1'), 'background');

    expect(result.white).toBe(1);
    expect(schedule).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 'background');
  });
  it("fetch-through-schedule: fetchCloudEval sends through schedule as 'now'", async () => {
    const result = await fetchCloudEval('8/8/8/8/8/8/8/K4k2 w - - 0 1');

    expect(result?.depth).toBe(30);
    expect(schedule).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 'now');
  });
});
