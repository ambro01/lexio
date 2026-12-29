// PostToolUse (Write|Edit): lint the file the agent just edited, and only that file. Reports, never fixes:
// rewriting the file here would make the agent's next edit fail.
import { appendFileSync, existsSync, mkdirSync, realpathSync } from "node:fs";
import path from "node:path";
import {
  LINTED,
  binOf,
  checkoutOf,
  readPayload,
  registryFile,
  report,
  repositoryOf,
  runNode,
  shorten,
} from "./lib.mjs";

const TIMEOUT_MS = 25_000; // Below the 30 s limit in settings.json, so that a slow run is reported.

async function main() {
  const payload = readPayload();
  const cwd = payload.cwd || process.cwd();
  const edited = payload.tool_input?.file_path;
  if (typeof edited !== "string" || !LINTED.test(edited)) return;
  if (!existsSync(path.resolve(cwd, edited))) return;
  const file = realpathSync.native(path.resolve(cwd, edited));

  // The checkout of the edited file, not $CLAUDE_PROJECT_DIR: that one is stale after EnterWorktree.
  // Files of other repositories are skipped, every worktree of this one is checked.
  const root = checkoutOf(path.dirname(file));
  if (!root || repositoryOf(root) !== repositoryOf(cwd)) return;

  // The Stop hook sweeps this checkout too, even when it is not the session's cwd.
  const registry = registryFile(payload.session_id);
  if (registry) {
    mkdirSync(path.dirname(registry), { recursive: true });
    appendFileSync(registry, `${root}\n`);
  }

  const relative = path.relative(root, file).replaceAll("\\", "/");
  let eslint;
  try {
    eslint = binOf(root, "eslint");
  } catch (error) {
    report(`ESLint could not run for ${relative} (are dependencies installed?): ${error.message}`);
    return;
  }
  const config = path.join(root, ".claude/hooks/eslint.fast.config.mjs");
  const result = await runNode(root, [eslint, "--quiet", "--no-warn-ignored", "-c", config, relative], TIMEOUT_MS);
  if (result.timedOut) {
    report(`ESLint did not finish for ${relative} in ${TIMEOUT_MS / 1000} s. Not checked; end of turn lints it again.`);
  } else if (!result.ok) {
    report(`ESLint reported errors in ${relative}:\n${shorten(result.output)}`);
  }
}

await main().catch((error) => report(`Hook lint-edited-file.mjs crashed: ${error.stack}`));
