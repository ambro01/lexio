// Runs the real hook scripts with real git, in throwaway repositories. ESLint, Vitest and Astro are stubs that look for
// a marker in the files, except in the "real ESLint" cases.
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const REPO = path.resolve(import.meta.dirname, "../..");
const LINT = ".claude/hooks/lint-edited-file.mjs";
const STOP = ".claude/hooks/end-of-turn.mjs";

// Git sets GIT_DIR and friends when this runs inside a git hook; they would point the cases at this repository.
const ENV = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));

const temporary = [];
afterAll(() => {
  for (const dir of temporary) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

function write(root, file, content) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

const git = (cwd, ...args) => execFileSync("git", args, { cwd, env: ENV, encoding: "utf8", stdio: "pipe" });

function commitAll(root) {
  git(root, "add", "-A");
  git(root, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "init", "--no-verify");
}

function tempDir(parent = os.tmpdir()) {
  mkdirSync(parent, { recursive: true });
  const dir = realpathSync.native(mkdtempSync(path.join(parent, "agent-hooks-")));
  temporary.push(dir);
  return dir;
}

// Each stub logs that it ran, then fails when a file it looks at contains its marker.
const stub = (name, marker, files) => `
const fs = require("node:fs");
fs.appendFileSync("ran.log", "${name}\\n");
const bad = ${files}.filter((f) => fs.existsSync(f) && fs.readFileSync(f, "utf8").includes("${marker}"));
if (bad.length) { console.log("${marker} in " + bad.join(", ")); process.exit(1); }
`;

function installStubs(root) {
  const stubs = {
    eslint: stub("eslint", "LINT_ERROR", "process.argv.slice(2)"),
    vitest: stub("vitest", "TEST_ERROR", '["src/a.ts"]'),
    astro: stub("astro", "TYPE_ERROR", '["src/a.ts"]'),
  };
  for (const [name, code] of Object.entries(stubs)) {
    write(root, `node_modules/${name}/package.json`, JSON.stringify({ name, bin: { [name]: "./bin.cjs" } }));
    write(root, `node_modules/${name}/bin.cjs`, code);
  }
}

function buildTemplate() {
  const root = tempDir();
  git(root, "init", "-q");
  git(root, "config", "core.autocrlf", "false");
  cpSync(path.join(REPO, ".claude/hooks"), path.join(root, ".claude/hooks"), { recursive: true });
  write(root, ".gitignore", "node_modules/\nran.log\n");
  write(root, "package.json", "{}");
  write(root, "README.md", "clean\n");
  write(root, "src/a.ts", "clean\n");
  write(
    root,
    "scripts/check-ui-literals.mjs",
    'import { readFileSync } from "node:fs";\nif (readFileSync("src/a.ts", "utf8").includes("UI_ERROR")) { console.log("UI_ERROR"); process.exit(1); }\n',
  );
  commitAll(root);
  return root;
}

// Built once and copied for every case: git init and commit are the slow part.
const TEMPLATE = buildTemplate();

function makeRepo({ stubs = true } = {}) {
  const root = tempDir();
  cpSync(TEMPLATE, root, { recursive: true });
  if (stubs) installStubs(root);
  return root;
}

const ran = (root) => (existsSync(path.join(root, "ran.log")) ? readFileSync(path.join(root, "ran.log"), "utf8") : "");

function run(command, args, { cwd, input, env = {} }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env: { ...ENV, ...env }, windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ code, stdout, stderr });
    });
    child.stdin.on("error", () => undefined); // The hook may exit before it reads stdin.
    child.stdin.end(typeof input === "string" ? input : JSON.stringify(input));
  });
}

const hook = (root, script, input, options = {}) =>
  run(process.execPath, [path.join(root, script)], { cwd: root, input, ...options });
const edit = (cwd, file, extra = {}) => ({ cwd, tool_name: "Edit", tool_input: { file_path: file }, ...extra });
const session = () => `agent-hooks-test-${randomUUID()}`;

const PASS = { code: 0, stdout: "", stderr: "" };

describe.concurrent("lint-edited-file", () => {
  it("sends the agent the file and the problem when the edited file is broken", async () => {
    const root = makeRepo();
    write(root, "src/a.ts", "LINT_ERROR\n");
    const result = await hook(root, LINT, edit(root, path.join(root, "src/a.ts")));
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("src/a.ts");
    expect(result.stderr).toContain("LINT_ERROR");
  });

  it("checks only the edited file", async () => {
    const root = makeRepo();
    write(root, "src/other.ts", "LINT_ERROR\n");
    expect(await hook(root, LINT, edit(root, path.join(root, "src/a.ts")))).toEqual(PASS);
    expect(ran(root)).toBe("eslint\n");
  });

  it("resolves a relative path against the payload cwd", async () => {
    const root = makeRepo();
    write(root, "src/a.ts", "LINT_ERROR\n");
    const result = await hook(root, LINT, edit(path.join(root, "src"), "a.ts"), { cwd: os.tmpdir() });
    expect(result.code).toBe(2);
  });

  it.each([
    ["a file type ESLint does not cover", (root) => edit(root, path.join(root, "README.md"))],
    ["a file that does not exist", (root) => edit(root, path.join(root, "src/missing.ts"))],
    ["a tool call without a path", (root) => ({ cwd: root, tool_name: "Edit", tool_input: {} })],
    ["an empty object", () => ({})],
    ["a payload that is not JSON", () => "not json"],
    ["an empty stdin", () => ""],
  ])("passes without linting for %s", async (_name, payload) => {
    const root = makeRepo();
    write(root, "README.md", "LINT_ERROR\n");
    expect(await hook(root, LINT, payload(root))).toEqual(PASS);
    expect(ran(root)).toBe("");
  });

  it("skips a broken file of another repository", async () => {
    const root = makeRepo();
    const other = makeRepo();
    write(other, "src/a.ts", "LINT_ERROR\n");
    expect(await hook(root, LINT, edit(root, path.join(other, "src/a.ts")))).toEqual(PASS);
    expect(ran(other)).toBe("");
  });

  it("fails when ESLint is not installed", async () => {
    const root = makeRepo({ stubs: false });
    const result = await hook(root, LINT, edit(root, path.join(root, "src/a.ts")));
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("could not run");
  });
});

describe.concurrent("end-of-turn", () => {
  it.each([
    ["LINT_ERROR", "ESLint on changed files"],
    ["TEST_ERROR", "Unit tests"],
    ["TYPE_ERROR", "Typecheck"],
    ["UI_ERROR", "UI literals"],
  ])("blocks on %s written straight to disk", async (marker, title) => {
    const root = makeRepo();
    write(root, "src/a.ts", `${marker}\n`);
    const result = await hook(root, STOP, { cwd: root, stop_hook_active: false });
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(`${title}`);
    expect(result.stderr).toContain(marker);
    expect(result.stderr.match(/failed:/g)).toHaveLength(1);
  });

  it("names a broken untracked file", async () => {
    const root = makeRepo();
    write(root, "src/new page.astro", "LINT_ERROR\n");
    const result = await hook(root, STOP, { cwd: root });
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("src/new page.astro");
  });

  it("passes after running every check when the changed files are clean", async () => {
    const root = makeRepo();
    write(root, "src/a.ts", "still clean\n");
    expect(await hook(root, STOP, { cwd: root })).toEqual(PASS);
    expect(ran(root).trim().split("\n").sort()).toEqual(["astro", "eslint", "vitest"]);
  });

  it("still tests and typechecks when a file was only deleted", async () => {
    const root = makeRepo();
    write(root, "src/b.ts", "clean\n");
    commitAll(root);
    rmSync(path.join(root, "src/b.ts"));
    expect(await hook(root, STOP, { cwd: root })).toEqual(PASS);
    expect(ran(root).trim().split("\n").sort()).toEqual(["astro", "vitest"]);
  });

  it.each([
    ["nothing changed", () => undefined],
    ["only Markdown changed", (root) => write(root, "README.md", "changed\n")],
    ["only agent tooling changed", (root) => write(root, ".claude/skills/x/run.mjs", "LINT_ERROR\n")],
    ["only a migration changed", (root) => write(root, "supabase/migrations/1.sql", "select 1;\n")],
  ])("runs no check when %s", async (_name, change) => {
    const root = makeRepo();
    change(root);
    expect(await hook(root, STOP, { cwd: root })).toEqual(PASS);
    expect(ran(root)).toBe("");
  });

  it("lets the agent finish on the second attempt, even when still broken", async () => {
    const root = makeRepo();
    write(root, "src/a.ts", "LINT_ERROR\n");
    expect(await hook(root, STOP, { cwd: root, stop_hook_active: true })).toEqual(PASS);
    expect(ran(root)).toBe("");
  });

  it.each([["{}"], ["not json"], [""]])("falls back to its own directory for the payload %j", async (payload) => {
    const root = makeRepo();
    expect(await hook(root, STOP, payload)).toEqual(PASS);
  });

  it("fails when the tools are not installed", async () => {
    const root = makeRepo({ stubs: false });
    write(root, "src/a.ts", "changed\n");
    const result = await hook(root, STOP, { cwd: root });
    expect(result.code).toBe(2);
    expect(result.stderr.match(/could not run/g)).toHaveLength(3);
  });

  it("tells the user when there is no checkout to check", async () => {
    const root = makeRepo();
    const result = await hook(root, STOP, { cwd: tempDir() });
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).systemMessage).toContain("not checked");
  });

  it("checks the session's checkout, not the one in CLAUDE_PROJECT_DIR", async () => {
    const root = makeRepo();
    const stale = makeRepo();
    write(root, "src/a.ts", "changed\n");
    write(stale, "src/a.ts", "LINT_ERROR\n");
    expect(await hook(root, STOP, { cwd: root }, { env: { CLAUDE_PROJECT_DIR: stale } })).toEqual(PASS);
    expect(ran(stale)).toBe("");
  });

  it("sweeps a sibling worktree edited in this session", async () => {
    const root = makeRepo();
    const worktree = path.join(tempDir(), "sibling");
    git(root, "worktree", "add", "-q", worktree);
    installStubs(worktree);
    const session_id = session();
    expect(await hook(root, LINT, edit(root, path.join(worktree, "src/a.ts"), { session_id }))).toEqual(PASS);

    write(worktree, "src/a.ts", "TEST_ERROR\n");
    const blocked = await hook(root, STOP, { cwd: root, session_id });
    expect(blocked.code).toBe(2);
    expect(blocked.stderr).toContain("sibling");

    // Clears the registry of this session as well.
    write(worktree, "src/a.ts", "clean again\n");
    expect(await hook(root, STOP, { cwd: root, session_id })).toEqual(PASS);
  });
});

/** Claude Code runs hook commands in Git Bash on Windows; a bare `bash` there can be WSL. */
function shell() {
  if (process.platform !== "win32") return "sh";
  return path.resolve(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "../../../bin/bash.exe");
}

describe.concurrent("settings.json", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(REPO, ".claude/settings.json"), "utf8"));

  it("registers each script once, on the event it is written for", () => {
    const commands = (groups) => groups.flatMap((group) => group.hooks.map((entry) => entry.command));
    expect(Object.keys(hooks).sort()).toEqual(["PostToolUse", "Stop"]);
    expect(hooks.PostToolUse.map((group) => group.matcher)).toEqual(["Write|Edit"]);
    expect(commands(hooks.PostToolUse)).toEqual([expect.stringContaining(LINT)]);
    expect(commands(hooks.Stop)).toEqual([expect.stringContaining(STOP)]);
  });

  it("reaches both scripts from a subdirectory of a worktree when CLAUDE_PROJECT_DIR is gone", async () => {
    const root = makeRepo();
    const worktree = path.join(tempDir(), "work tree");
    git(root, "worktree", "add", "-q", "-b", "other", worktree);
    installStubs(worktree);
    write(worktree, "src/a.ts", "LINT_ERROR\n");
    const cwd = path.join(worktree, "src");
    const input = { ...edit(cwd, path.join(cwd, "a.ts")), stop_hook_active: false };
    for (const event of ["PostToolUse", "Stop"]) {
      const { command } = hooks[event][0].hooks[0];
      const env = { CLAUDE_PROJECT_DIR: path.join(os.tmpdir(), "does-not-exist") };
      const result = await run(shell(), ["-c", command], { cwd, input, env });
      expect(result.code, result.stderr).toBe(2);
      expect(result.stderr).toContain("LINT_ERROR");
    }
  });
});

// One at a time: started together on a busy machine, they can run into the time limit of the hook.
describe("real ESLint with the fast config", () => {
  // Inside node_modules, so that the config finds the installed plugins.
  function makeRealRepo() {
    const root = tempDir(path.join(REPO, "node_modules/.cache"));
    git(root, "init", "-q");
    for (const file of [".claude/hooks", "eslint.config.js", "tsconfig.json", "package.json", ".gitignore"]) {
      cpSync(path.join(REPO, file), path.join(root, file), { recursive: true });
    }
    return root;
  }

  it.each([
    ["src/broken.ts", "const unused = 1;\n", 2, "'unused' is assigned a value but never used"],
    ["src/broken.astro", "---\nconst unused = 1;\n---\n\n<p>x</p>\n", 2, "'unused' is assigned a value but never used"],
    ["src/clean.ts", "export const used = 1;\n", 0, ""],
  ])("%s", async (file, content, code, message) => {
    const root = makeRealRepo();
    write(root, file, content);
    const result = await hook(root, LINT, edit(root, path.join(root, file)));
    expect(result.code, result.stderr).toBe(code);
    expect(result.stderr).toContain(message);
  });
});
