import { afterEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n/i18n";
import { nagInfo } from "./nags";

afterEach(async () => {
  await setLang("en-GB");
});

describe("an annotation the app has no symbol for", () => {
  it("shows its PGN code, $ and number, as symbol and in its text", async () => {
    await setLang("en-GB");
    expect(nagInfo(147)).toEqual({ symbol: "$147", text: "Annotation $147" });
    await setLang("es");
    expect(nagInfo(147).text).toBe("Anotación $147");
    await setLang("nl");
    expect(nagInfo(147).text).toBe("Annotatie $147");
  });

  it("keeps its own symbol and text when the app knows it", async () => {
    await setLang("en-GB");
    expect(nagInfo(1).symbol).toBe("!");
  });
});
