// Stop: check everything changed since the last commit before the agent finishes. It gets one retry.
// Also catches files rewritten through a shell command, which never reach the per-edit hook.
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { LINTED, binOf, checkoutOf, git, readPayload, registryFile, report, runNode, shorten } from "./lib.mjs";

const DEADLINE = Date.now() + 170_000; // Below the 180 s limit in settings.json, so that a slow run is reported.

/** ESLint ignores these directories, and no other check reads them. */
const TOOLING = /^\.(claude|agents)\//;
/** No check reads these, unless the file is one ESLint covers. */
const UNCHECKED = /^(context|docs|supabase|\.github|\.husky)\/|\.md$/;

const isChecked = (file) => !TOOLING.test(file) && (LINTED.test(file) || !UNCHECKED.test(file));

function changedFiles(root) {
  const tracked = git(root, "diff", "--name-only", "--no-renames", "-z", "HEAD");
  const untracked = git(root, "ls-files", "-o", "--exclude-standard", "-z");
  if (tracked === null || untracked === null) throw new Error(`git could not list the changed files in ${root}`);
  return [...new Set(`${tracked}\0${untracked}`.split("\0").filter(Boolean))];
}

/** Error text for one check, or null when it passed. */
async function check(root, title, args) {
  let argv;
  try {
    argv = args();
  } catch (error) {
    return `${title} could not run (are dependencies installed?): ${error.message}`;
  }
  const result = await runNode(root, argv, Math.max(DEADLINE - Date.now(), 1));
  if (result.timedOut) return `${title} did not finish in time, so it is not checked.\n${shorten(result.output)}`;
  return result.ok ? null : `${title} failed:\n${shorten(result.output)}`;
}

async function checkCheckout(root) {
  const changed = changedFiles(root).filter(isChecked);
  if (changed.length === 0) return [];
  const linted = changed.filter((file) => LINTED.test(file) && existsSync(path.join(root, file)));

  // Independent checks, run together: about 50 s instead of 110 s.
  const results = await Promise.all([
    linted.length > 0 &&
      check(root, "ESLint on changed files", () => [
        binOf(root, "eslint"),
        "--quiet",
        "--no-warn-ignored",
        "--",
        ...linted,
      ]),
    check(root, "Unit tests (npm test)", () => [binOf(root, "vitest"), "run"]),
    check(root, "Typecheck (astro check)", () => [binOf(root, "astro"), "check"]),
    check(root, "UI literals (npm run check:ui-literals)", () => ["scripts/check-ui-literals.mjs"]),
  ]);
  return results.filter(Boolean).map((problem) => `[${root}] ${problem}`);
}

async function main() {
  const payload = readPayload();
  // Already sent back once by this hook: let the agent finish. Pre-commit and CI catch the rest.
  if (payload.stop_hook_active === true) return;

  const cwd = payload.cwd || process.cwd();
  const registry = registryFile(payload.session_id);
  const registered = registry && existsSync(registry) ? readFileSync(registry, "utf8").split("\n") : [];
  const roots = new Set([checkoutOf(cwd), ...registered].filter((root) => root && existsSync(root)));
  if (roots.size === 0) {
    process.stdout.write(
      JSON.stringify({ systemMessage: `end-of-turn hook: no git checkout at ${cwd}, not checked.` }),
    );
    return;
  }

  // One checkout at a time: each one already keeps several cores busy.
  const problems = [];
  for (const root of roots) problems.push(...(await checkCheckout(root)));

  if (problems.length > 0) {
    report(`Fix these before you finish:\n\n${problems.join("\n\n")}`);
  } else if (registry) {
    rmSync(registry, { force: true });
  }
}

await main().catch((error) => report(`Hook end-of-turn.mjs crashed: ${error.stack}`));
