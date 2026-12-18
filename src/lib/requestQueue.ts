// The one queue every Lichess request goes through: one request at a time, lookups a player waits for first.
import { type Clock, RequestPacing } from "./requestPacing";

/** 'now': a screen the player is on waits for it (Build, Tree, play, cloud eval). 'background': nobody waits. */
export type Priority = "now" | "background";

type Request = () => Promise<Response>;
type Send = (request: Request) => Promise<Response>;
type Waiting = {
  request: Request;
  resolve: (response: Response) => void;
  reject: (error: unknown) => void;
};

/** A queue that hands `send` one request at a time, every waiting 'now' before any waiting 'background'. */
export function createRequestQueue(send: Send) {
  const waiting: Record<Priority, Waiting[]> = { now: [], background: [] };
  let sending = false;

  const next = () => waiting.now.shift() ?? waiting.background.shift();

  async function drain() {
    sending = true;
    for (let item = next(); item; item = next()) {
      try {
        item.resolve(await send(item.request));
      } catch (error) {
        item.reject(error);
      }
    }
    sending = false;
  }

  return {
    schedule(request: Request, priority: Priority): Promise<Response> {
      return new Promise<Response>((resolve, reject) => {
        waiting[priority].push({ request, resolve, reject });
        if (!sending) void drain();
      });
    },
  };
}

const realClock: Clock = {
  now: () => Date.now(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

const pacing = new RequestPacing(3000, realClock);
const lichess = createRequestQueue((request) => pacing.send(request));

/** Sends a Lichess request through the app's one queue, paced. */
export const schedule = lichess.schedule;
