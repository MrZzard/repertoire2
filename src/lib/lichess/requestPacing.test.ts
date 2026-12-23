import { afterEach, describe, expect, it, vi } from "vitest";
import { defined } from "../../test/defined";
import {
  type Clock,
  ExplorerUnavailableError,
  RequestPacing,
} from "./requestPacing";

/** A clock that only moves when waited on, and records what it was asked to wait. */
function fakeClock() {
  let time = 0;
  const waits: number[] = [];
  const clock: Clock = {
    now: () => time,
    wait: async (ms) => {
      waits.push(ms);
      time += ms;
    },
  };
  return { clock, waits, now: () => time };
}

/** A request that answers with the given statuses in turn, and records when it was sent. */
function answers(clock: Clock, ...statuses: number[]) {
  const sentAt: number[] = [];
  const request = async () => {
    sentAt.push(clock.now());
    return new Response("{}", {
      status: statuses[Math.min(sentAt.length, statuses.length) - 1],
    });
  };
  return { request, sentAt };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("RequestPacing", { tags: ["acceptance"] }, () => {
  it("paced-start: the first request is sent at once and its response returned", async () => {
    const { clock, waits } = fakeClock();
    const { request, sentAt } = answers(clock, 200);

    const response = await new RequestPacing(3000, clock).send(request);

    expect(response.status).toBe(200);
    expect(sentAt).toEqual([0]);
    expect(waits).toEqual([]);
  });
  it("paced-start: the next request starts 3 s after the one before started", async () => {
    const { clock } = fakeClock();
    const { request, sentAt } = answers(clock, 200);
    const pacing = new RequestPacing(3000, clock);

    await pacing.send(request);
    await clock.wait(1000);
    await pacing.send(request);

    expect(sentAt).toEqual([0, 3000]);
  });
  it("paced-success: an answer below 500 other than 429 (a 404) is returned as is, sent once", async () => {
    const { clock, waits } = fakeClock();
    const { request, sentAt } = answers(clock, 404, 200);

    const response = await new RequestPacing(3000, clock).send(request);

    expect(response.status).toBe(404);
    expect(sentAt).toEqual([0]);
    expect(waits).toEqual([]);
  });
  it.each([
    { case: "a 429", failure: () => new Response("", { status: 429 }) },
    { case: "a 503", failure: () => new Response("", { status: 503 }) },
    // Browsers word it "Failed to fetch" or "NetworkError when attempting to fetch resource.", Node "fetch failed".
    {
      case: "a network error",
      failure: () => Promise.reject(new TypeError("Failed to fetch")),
    },
  ])(
    "paced-failure: $case is sent again after a 61 s pause, then answered",
    async ({ failure }) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const { clock, waits } = fakeClock();
      const sentAt: number[] = [];
      const request = async () => {
        sentAt.push(clock.now());
        return sentAt.length === 1
          ? failure()
          : new Response("{}", { status: 200 });
      };

      const response = await new RequestPacing(3000, clock).send(request);

      expect(response.status).toBe(200);
      expect(sentAt).toEqual([0, 61_000]);
      expect(waits).toEqual([61_000]);
    },
  );
  it("paced-failure: a 429 warns that Lichess asked to slow down", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { clock } = fakeClock();
    const { request } = answers(clock, 429, 200);

    await new RequestPacing(3000, clock).send(request);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining("61 s"));
  });
  it("paced-failure: a network error while reading the body is sent again after a pause", async () => {
    const { clock } = fakeClock();
    const sentAt: number[] = [];
    const dropped = () =>
      new Response(
        new ReadableStream({
          start: (c) => c.error(new TypeError("network error")),
        }),
      );
    const request = async () => {
      sentAt.push(clock.now());
      return sentAt.length === 1 ? dropped() : new Response('{"white":1}');
    };

    const response = await new RequestPacing(3000, clock).send(request);

    expect(await response.json()).toEqual({ white: 1 });
    expect(sentAt).toEqual([0, 61_000]);
  });
  it("paced-failure: the pause grows × 1.1 per failure in a row: 61 s, 67.1 s, 73.81 s, 81.191 s", async () => {
    const { clock, waits } = fakeClock();
    const { request } = answers(clock, 503, 503, 503, 503, 200);

    const response = await new RequestPacing(3000, clock).send(request);

    expect(response.status).toBe(200);
    expect(waits).toEqual([61_000, 67_100, 73_810, 81_191]);
  });
  it("paced-failure: a failure widens the spacing × 1.1: the next request starts 3.3 s × 0.95 = 3.135 s after", async () => {
    const { clock } = fakeClock();
    const { request, sentAt } = answers(clock, 503, 200);
    const pacing = new RequestPacing(3000, clock);

    await pacing.send(request);
    await pacing.send(request);

    expect(sentAt).toEqual([0, 61_000, 64_135]);
  });
  it("paced-success: a success narrows the spacing × 0.95 but not below 3 s", async () => {
    const { clock } = fakeClock();
    const { request, sentAt } = answers(clock, 503, 200);
    const pacing = new RequestPacing(3000, clock);

    for (let i = 0; i < 4; i++) await pacing.send(request);

    // 3.3 s after the failure, then 3.135 s, then 2.978 s raised to 3 s.
    expect(sentAt).toEqual([0, 61_000, 64_135, 67_135, 70_135]);
  });
  it("paced-failure: the spacing widens to at most 30 s", async () => {
    const { clock } = fakeClock();
    const failing = answers(clock, 503);
    const pacing = new RequestPacing(3000, clock);

    // Seven give-ups widen the spacing 28 times: 3 s × 1.1²⁸ would be 43 s.
    for (let i = 0; i < 7; i++)
      await expect(pacing.send(failing.request)).rejects.toThrow(
        ExplorerUnavailableError,
      );
    const lastStart = clock.now();
    const { request, sentAt } = answers(clock, 200);
    await pacing.send(request);

    expect(sentAt[0] - lastStart).toBe(30_000);
  });
  it("paced-give-up: the 5th failure in a row fails as unavailable, with the spacing unchanged by it", async () => {
    const { clock, waits } = fakeClock();
    const { request, sentAt } = answers(clock, 503, 503, 503, 503, 503, 200);
    const pacing = new RequestPacing(3000, clock);

    await expect(pacing.send(request)).rejects.toBeInstanceOf(
      ExplorerUnavailableError,
    );
    expect(sentAt).toHaveLength(5);
    expect(waits).toEqual([61_000, 67_100, 73_810, 81_191]);

    // Four failures widened the spacing to 3 s × 1.1⁴ = 4.392 s; the fifth leaves it there.
    const gaveUpAt = clock.now();
    await pacing.send(request);
    expect(defined(sentAt.at(-1), "a sent request") - gaveUpAt).toBe(4392);
  });
  it("other-errors-rethrown: an error other than a TypeError is rethrown at once, sent once", async () => {
    const { clock, waits } = fakeClock();
    const bug = new RangeError("a bug");
    let sent = 0;
    const request = async () => {
      sent++;
      throw bug;
    };

    await expect(new RequestPacing(3000, clock).send(request)).rejects.toBe(
      bug,
    );
    expect(sent).toBe(1);
    expect(waits).toEqual([]);
  });
});
