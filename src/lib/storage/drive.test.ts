// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../i18n/i18n";
import { requestToken } from "./drive";

afterEach(() => {
  vi.restoreAllMocks();
  window.google = undefined;
  localStorage.clear();
});

/** Google's script, already on the page, handing out the given token. */
function googleGranting(token: string): NonNullable<Window["google"]> {
  return {
    accounts: {
      oauth2: {
        initTokenClient: (config) => ({
          requestAccessToken: () =>
            config.callback({ access_token: token, expires_in: 3600 }),
        }),
        revoke: () => {},
      },
    },
  };
}

describe("requestToken", () => {
  it("KEPT: with Google's script on the page, resolves with the token it grants", async () => {
    window.google = googleGranting("tok-1");
    await expect(requestToken()).resolves.toBe("tok-1");
  });

  it("BUG-FOUND: a script that loads without setting up Google's sign-in rejects with the load message", async () => {
    vi.spyOn(document.head, "appendChild").mockImplementation((node) => {
      queueMicrotask(() =>
        (node as HTMLScriptElement).onload?.(new Event("load")),
      );
      return node;
    });
    await expect(requestToken()).rejects.toThrow(t("ms.gsiLoad"));
  });
});
