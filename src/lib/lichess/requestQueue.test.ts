import { describe, expect, it } from "vitest";
import { createRequestQueue } from "./requestQueue";

/** A sender that holds each request until the test settles it, and records which requests it was handed. */
function heldSender() {
  const sent: string[] = [];
  const pending: {
    resolve: (r: Response) => void;
    reject: (e: unknown) => void;
  }[] = [];
  const send = (request: () => Promise<Response>) => {
    void request();
    return new Promise<Response>((resolve, reject) =>
      pending.push({ resolve, reject }),
    );
  };
  const named = (name: string) => async () => {
    sent.push(name);
    return new Response(name);
  };
  return {
    send,
    sent,
    named,
    answer: (i: number) => pending[i].resolve(new Response("ok")),
    fail: (i: number) => pending[i].reject(new Error("down")),
  };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe("request queue", { tags: ["acceptance"] }, () => {
  it("waiting-lookups-first: a request is handed to the sender and its response returned", async () => {
    const queue = createRequestQueue((request) => request());

    const response = await queue.schedule(
      async () => new Response("answer"),
      "now",
    );

    expect(await response.text()).toBe("answer");
  });
  it("waiting-lookups-first: the next request is sent only once the one before has settled, failed included", async () => {
    const sender = heldSender();
    const queue = createRequestQueue(sender.send);

    const first = queue.schedule(sender.named("a"), "now");
    void queue.schedule(sender.named("b"), "now");
    void queue.schedule(sender.named("c"), "background");
    await settle();
    expect(sender.sent).toEqual(["a"]);

    sender.fail(0);
    await expect(first).rejects.toThrow("down");
    await settle();
    expect(sender.sent).toEqual(["a", "b"]);

    sender.answer(1);
    await settle();
    expect(sender.sent).toEqual(["a", "b", "c"]);
  });
  it("waiting-lookups-first: a 'now' request queued behind waiting background ones is sent next", async () => {
    const sender = heldSender();
    const queue = createRequestQueue(sender.send);

    void queue.schedule(sender.named("bg1"), "background");
    void queue.schedule(sender.named("bg2"), "background");
    void queue.schedule(sender.named("bg3"), "background");
    void queue.schedule(sender.named("now"), "now");
    await settle();
    expect(sender.sent).toEqual(["bg1"]);

    for (let i = 0; i < 3; i++) {
      sender.answer(i);
      await settle();
    }
    expect(sender.sent).toEqual(["bg1", "now", "bg2", "bg3"]);
  });
});
