import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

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

  // Runs the real hook through `git commit` in a scratch repository whose `check` script is a stub.
  describe("pre-commit", { tags: ["medium"] }, () => {
    const hooksPath = fileURLToPath(new URL("../.githooks", import.meta.url));
    const identity = [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgsign=false",
    ];
    // This suite also runs inside the hook itself, where git exports GIT_DIR and GIT_INDEX_FILE for the outer
    // repository: the scratch repository's git must not inherit them.
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
    );
    let repo = "";

    afterEach(() => {
      if (repo) rmSync(repo, { recursive: true, force: true });
    });

    function git(...args: string[]) {
      return spawnSync("git", [...identity, ...args], {
        cwd: repo,
        env,
        encoding: "utf8",
      });
    }

    /** Runs a setup step, failing the test there rather than letting the commit under test fail for its reason. */
    function setup(...args: string[]) {
      const result = git(...args);
      if (result.status !== 0) {
        throw new Error(
          `git ${args.join(" ")} failed: ${result.error?.message ?? result.stderr}`,
        );
      }
    }

    /** Commits a newly staged file, after `prepare` has had its say on the working tree, with `check` as the check. */
    function commitWith(check: string, prepare: () => void = () => {}) {
      repo = mkdtempSync(join(tmpdir(), "pre-commit-"));
      setup("init", "-q");
      writeFileSync(
        join(repo, "package.json"),
        JSON.stringify({ scripts: { check: "node check.mjs" } }),
      );
      writeFileSync(join(repo, "check.mjs"), check);
      writeFileSync(join(repo, "tracked.txt"), "original\n");
      setup("add", "-A");
      setup("commit", "-q", "--no-verify", "-m", "initial");
      prepare();
      writeFileSync(join(repo, "staged.txt"), "staged\n");
      setup("add", "staged.txt");
      return git(
        "-c",
        `core.hooksPath=${hooksPath}`,
        "commit",
        "-q",
        "-m",
        "change",
      );
    }

    it("HOOK-CHECK: a failing check refuses the commit", () => {
      const commit = commitWith(
        'console.error("stub check failed"); process.exit(1);',
      );
      expect(commit.status).not.toBe(0);
      expect(commit.stderr).toContain("stub check failed");
    });

    it("HOOK-REWRITE: a check that rewrites a tracked file refuses the commit and asks to review and stage it", () => {
      const commit = commitWith(
        'import { appendFileSync } from "node:fs"; appendFileSync("tracked.txt", "rewritten\\n");',
      );
      expect(commit.status).not.toBe(0);
      expect(commit.stderr).toContain("Review and stage them");
    });

    it("HOOK-REWRITE: an unstaged change the check leaves alone does not stop the commit", () => {
      const commit = commitWith('console.error("stub check ran");', () =>
        writeFileSync(join(repo, "tracked.txt"), "edited, not staged\n"),
      );
      expect(commit.status).toBe(0);
      // Without this, the test would also pass if the hook never ran.
      expect(commit.stderr).toContain("stub check ran");
    });
  });
});
