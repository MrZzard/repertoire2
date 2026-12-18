#!/usr/bin/env node
// Copied from repertoire-forge at commit 5c8e04e (scripts/run-silent.mjs); since then a pass also prints the test count.
// Run a test, build or lint command quietly: one line on a pass, the failure on
// a fail. The full output always goes to a log file, so nothing is lost.
//
// Usage: node run-silent.mjs "<label>" -- <command...>
//   The words after -- are joined with spaces and run by the shell, so a
//   command whose arguments hold quotes or spaces goes in as one string.
//   A failure longer than RUN_SILENT_MAX_LINES (default 200) prints its first
//   60 and last 120 lines: the first error and the summary.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const sep = process.argv.indexOf("--");
const label = process.argv[2];
const command = sep > 2 ? process.argv.slice(sep + 1).join(" ") : "";
if (!label || !command) {
  console.error('Usage: node run-silent.mjs "<label>" -- <command...>');
  process.exit(2);
}

const MAX_LINES = Number(process.env.RUN_SILENT_MAX_LINES) || 200;
const HEAD = Math.round(MAX_LINES * 0.3);
const TAIL = MAX_LINES - HEAD;

const slug =
  label
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "run";
const logDir = path.join(os.tmpdir(), "run-silent");
fs.mkdirSync(logDir, { recursive: true });
const logFile = path.join(logDir, `${slug}-${Date.now()}.log`);
const log = fs.createWriteStream(logFile);

const started = Date.now();
const chunks = [];
const child = spawn(command, {
  shell: true,
  // biome-ignore lint/style/useNamingConvention: an environment variable keeps its own name.
  env: { ...process.env, FORCE_COLOR: "0" },
});
for (const stream of [child.stdout, child.stderr]) {
  stream.on("data", (chunk) => {
    chunks.push(chunk);
    log.write(chunk);
  });
}

child.on("close", (code, signal) => {
  log.end();
  const exitCode = code ?? (signal ? 1 : 0);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const lines = Buffer.concat(chunks).toString().replace(/\n$/, "").split("\n");
  if (exitCode === 0) {
    const summary = summaryOf(lines);
    console.log(
      `✓ ${label} (${seconds}s)${summary ? `: ${summary}` : ""}  log: ${logFile}`,
    );
    process.exit(0);
  }
  console.log(`✗ ${label} (exit ${exitCode}, ${seconds}s)`);
  if (lines.length <= MAX_LINES) {
    console.log(lines.join("\n"));
  } else {
    console.log(lines.slice(0, HEAD).join("\n"));
    console.log(
      `\n… ${lines.length - MAX_LINES} lines omitted; full log: ${logFile}\n`,
    );
    console.log(lines.slice(-TAIL).join("\n"));
  }
  console.log(`log: ${logFile}`);
  process.exit(exitCode);
});

/**
 * The test runner's count line on a pass (vitest `Tests  163 passed (163)`, jest `Tests: 12 passed, 12 total`,
 * node --test `# pass 12`, pytest `=== 12 passed in 0.5s ===`), so the caller need not open the log for it.
 */
function summaryOf(lines) {
  const escapeCode = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
  const counts =
    /^(Tests:?\s+\d+ passed.*|[#ℹ] pass \d+|=+ .*\d+ passed.* =+)$/;
  return lines
    .map((line) => line.replace(escapeCode, "").trim())
    .findLast((line) => counts.test(line))
    ?.replace(/\s+/g, " ");
}

child.on("error", (err) => {
  console.log(`✗ ${label}: could not start: ${err.message}`);
  process.exit(1);
});
