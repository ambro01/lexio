// Shared by the agent hooks. Node instead of bash + jq: jq is not installed on every machine that runs this repo.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

/** Extensions ESLint covers in eslint.config.js. */
export const LINTED = /\.(ts|tsx|js|jsx|mjs|cjs|astro)$/;

/** Hook output is read by the model, not a terminal. */
const PLAIN_ENV = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" };

/** The payload from stdin; `{}` when it is empty or not a JSON object. */
export function readPayload() {
  try {
    const payload = JSON.parse(readFileSync(0, "utf8"));
    return payload !== null && typeof payload === "object" ? payload : {};
  } catch {
    return {};
  }
}

/** Trimmed stdout of a git command, or null when git fails. */
export function git(cwd, ...args) {
  try {
    const options = { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 };
    return execFileSync("git", args, options).trim();
  } catch {
    return null;
  }
}

/** Real path of the checkout containing `dir`, or null outside git. */
export function checkoutOf(dir) {
  const root = git(dir, "rev-parse", "--show-toplevel");
  return root ? realpathSync.native(root) : null;
}

/** Identifies the repository: the same for all of its worktrees. */
export function repositoryOf(dir) {
  const common = git(dir, "rev-parse", "--path-format=absolute", "--git-common-dir");
  return common ? realpathSync.native(common) : null;
}

/** File listing the checkouts edited in this session, or null without a session id. */
export function registryFile(sessionId) {
  const id = String(sessionId ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  return id ? path.join(os.tmpdir(), "claude-hooks", `${id}.roots`) : null;
}

/** Absolute path of an installed package's CLI. Throws when the package is not installed. */
export function binOf(root, name) {
  const require = createRequire(path.join(root, "package.json"));
  const manifest = require.resolve(`${name}/package.json`);
  return path.join(path.dirname(manifest), require(manifest).bin[name]);
}

function killTree(child) {
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  }
}

/** Runs a Node CLI in `cwd`. Never rejects; `timedOut` is set when the process was killed at `timeoutMs`. */
export function runNode(cwd, args, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd,
      env: PLAIN_ENV,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      detached: process.platform !== "win32",
    });
    let output = "";
    let timedOut = false;
    child.stdout.setEncoding("utf8").on("data", (chunk) => (output += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk) => (output += chunk));
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMs);
    child.on("error", (error) => (output += String(error)));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0 && !timedOut, timedOut, output: stripVTControlCharacters(output).trim() });
    });
  });
}

/** Keeps the start and the end of long tool output. */
export function shorten(text, head = 70, tail = 30) {
  const lines = text.split(/\r?\n/);
  if (lines.length <= head + tail) return text;
  const cut = lines.length - head - tail;
  return [...lines.slice(0, head), `... ${cut} lines cut ...`, ...lines.slice(-tail)].join("\n");
}

/** Exit 2 + stderr is the only combination Claude sees, for both PostToolUse and Stop. */
export function report(message) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 2;
}
