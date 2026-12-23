// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../i18n/i18n";
import { completeLoginIfRedirected } from "./lichess";

const PKCE_KEY = "repertoire2-lichess-pkce";

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  history.replaceState(null, "", "/");
});

describe("completeLoginIfRedirected", () => {
  it("KEPT: without an answer from Lichess in the address, does nothing", async () => {
    history.replaceState(null, "", "/?tab=tree#home");
    await expect(completeLoginIfRedirected()).resolves.toBeNull();
    expect(location.search).toBe("?tab=tree");
  });

  it("KEPT: a refused login clears the answer from the address and reports it", async () => {
    history.replaceState(null, "", "/?error=access_denied#home");
    await expect(completeLoginIfRedirected()).rejects.toThrow(
      t("lc.cancelled", { error: "access_denied" }),
    );
    expect(location.search).toBe("");
    expect(location.hash).toBe("#home");
  });

  it("KEPT: a granted login trades the code for a token and returns the account", async () => {
    sessionStorage.setItem(
      PKCE_KEY,
      JSON.stringify({ state: "s1", verifier: "v1" }),
    );
    history.replaceState(null, "", "/?code=c1&state=s1");
    const bodies: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith("/api/token")) {
          bodies.push(String(init?.body));
          return new Response(JSON.stringify({ access_token: "tok" }));
        }
        return new Response(JSON.stringify({ username: "magnus" }));
      }),
    );
    await expect(completeLoginIfRedirected()).resolves.toBe("magnus");
    expect(new URLSearchParams(bodies[0]).get("code")).toBe("c1");
    expect(location.search).toBe("");
  });
});
