import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("git hooks", { tags: ["acceptance"] }, () => {
  // Git silently skips a hook file without its executable bit, on Linux and macOS.
  it("HOOK-1: the pre-commit hook is tracked as executable", () => {
    const entry = execFileSync(
      "git",
      ["ls-files", "--stage", ".githooks/pre-commit"],
      {
        encoding: "utf8",
      },
    );
    expect(entry.split(" ")[0]).toBe("100755");
  });
});
