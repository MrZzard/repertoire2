// Spacing and back-off for Lichess requests: a port of extract-pgn's converter/src/explorer/RequestPacing.ts.
import { t } from "../i18n/i18n";

export interface Clock {
  now(): number;
  wait(ms: number): Promise<void>;
}

// Lichess's 429 page carries no Retry-After; its API docs say one minute is enough.
const firstPauseMs = 61_000;
const failureGrowth = 1.1;
const maxFailuresInARow = 5;
const spacingGrowth = 1.1;
const successShrink = 0.95;
const maxSpacingMultiplier = 10;
const tooManyRequests = 429;
const serverErrorFloor = 500;

type Failure = "tooManyRequests" | "unavailable";

/** Lichess failed too many times in a row (429, 5xx or no connection). */
export class ExplorerUnavailableError extends Error {
  constructor() {
    super(t("lc.unavailable"));
  }
}

/** Spaces out the requests to Lichess and pauses when it fails. */
export class RequestPacing {
  private lastStartedAt: number | undefined;
  private spacingMultiplier = 1;

  constructor(
    private readonly intervalMs: number,
    private readonly clock: Clock,
  ) {}

  async send(request: () => Promise<Response>): Promise<Response> {
    let failuresInARow = 0;
    for (;;) {
      await this.waitForTurn();
      const outcome = await this.attempt(request);
      if (typeof outcome !== "string") {
        this.spacingMultiplier = Math.max(
          this.spacingMultiplier * successShrink,
          1,
        );
        return outcome;
      }
      failuresInARow += 1;
      if (failuresInARow === maxFailuresInARow)
        throw new ExplorerUnavailableError();
      this.spacingMultiplier = Math.min(
        this.spacingMultiplier * spacingGrowth,
        maxSpacingMultiplier,
      );
      const pause = pauseAfter(failuresInARow);
      if (outcome === "tooManyRequests") {
        console.warn(
          `Lichess answered too many requests: backing off for ${Math.round(pause / 1000)} s`,
        );
      }
      await this.clock.wait(pause);
    }
  }

  private async attempt(
    request: () => Promise<Response>,
  ): Promise<Response | Failure> {
    this.lastStartedAt = this.clock.now();
    try {
      const response = await request();
      if (
        response.status === tooManyRequests ||
        response.status >= serverErrorFloor
      ) {
        await response.body?.cancel();
        return response.status === tooManyRequests
          ? "tooManyRequests"
          : "unavailable";
      }
      // Reading a clone here retries a connection dropped mid-body too, and leaves the body buffered for the caller.
      await response.clone().arrayBuffer();
      return response;
    } catch (error) {
      // fetch rejects with a TypeError when the network fails, worded differently by each browser (and Node).
      if (error instanceof TypeError) return "unavailable";
      throw error;
    }
  }

  private async waitForTurn() {
    if (this.lastStartedAt === undefined) return;
    const due = this.lastStartedAt + this.spacingMs() - this.clock.now();
    if (due > 0) await this.clock.wait(due);
  }

  private spacingMs() {
    return Math.round(this.intervalMs * this.spacingMultiplier);
  }
}

/** The pause before sending a request again: 61 s, then × 1.1 per failure in a row. */
function pauseAfter(failuresInARow: number) {
  return Math.round(firstPauseMs * failureGrowth ** (failuresInARow - 1));
}
