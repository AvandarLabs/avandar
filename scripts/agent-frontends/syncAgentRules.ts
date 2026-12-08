/**
 * Command line entry point for `pnpm agent-rules:sync`. Finds every
 * `AGENTS.md` in the repo (tracked, or new and not ignored) and creates or
 * verifies the sibling rule links that frontends which do not read
 * `AGENTS.md` need, such as Claude Code's `CLAUDE.md`.
 */
import { execFileSync } from "node:child_process";
import { lstatSync, readlinkSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { Acclimate } from "@avandar/acclimate";
// Node strips types without resolving extensionless paths, so the explicit
// extension is required when this file runs directly.
// oxlint-disable-next-line import/extensions
import { AgentFrontends } from "./AgentFrontends.ts";
// oxlint-disable-next-line import/extensions
import { AgentRulesSync } from "./AgentRulesSync.ts";
import type { PathState, RuleLinkAction } from "./AgentRulesSync";

const REPO_ROOT = join(import.meta.dirname, "..", "..");
const SYNC_COMMAND = "pnpm agent-rules:sync";

function _listRepoPaths(): string[] {
  const output = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { cwd: REPO_ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return output.split("\0").filter((path) => {
    return path.length > 0;
  });
}

function _inspectPath(relativePath: string): PathState {
  const absolutePath = join(REPO_ROOT, relativePath);
  try {
    const stats = lstatSync(absolutePath);
    if (stats.isSymbolicLink()) {
      return { kind: "symlink", target: readlinkSync(absolutePath) };
    }
    return { kind: "other" };
  } catch {
    return { kind: "missing" };
  }
}

function _applyAction(action: RuleLinkAction): void {
  const absolutePath = join(REPO_ROOT, action.linkPath);
  if (action.status === "retarget") {
    rmSync(absolutePath);
  }
  symlinkSync(AgentRulesSync.AGENTS_FILE_NAME, absolutePath);
  Acclimate.printSuccess(`Linked ${action.linkPath} -> AGENTS.md`);
}

function _reportProblems(problems: readonly RuleLinkAction[]): void {
  problems.forEach((action) => {
    Acclimate.printWarn(`${action.linkPath}: ${action.status}`);
  });
}

function _run(isCheckOnly: boolean): void {
  const frontends = AgentFrontends.load(REPO_ROOT);
  const agentsFiles = AgentRulesSync.findAgentsFiles(_listRepoPaths());
  Acclimate.printInfo(
    `Checking rule links for ${agentsFiles.length} AGENTS.md file(s)...`,
  );
  const actions = AgentRulesSync.planRuleLinks({
    agentsFiles,
    linkNames: AgentFrontends.listRuleLinkNames(frontends),
    inspectPath: _inspectPath,
  });
  const conflicts = actions.filter((action) => {
    return action.status === "conflict";
  });
  const pending = actions.filter((action) => {
    return action.status === "create" || action.status === "retarget";
  });
  if (conflicts.length > 0) {
    _reportProblems(conflicts);
    Acclimate.printError("A rule link path holds a real file.", {
      hint: "Move its content into the sibling AGENTS.md, delete the file, and rerun.",
    });
    process.exitCode = 1;
    return;
  }
  if (isCheckOnly && pending.length > 0) {
    _reportProblems(pending);
    Acclimate.printError("Rule links are out of sync.", {
      hint: `Run ${SYNC_COMMAND} and commit the result.`,
    });
    process.exitCode = 1;
    return;
  }
  pending.forEach(_applyAction);
  Acclimate.printSuccess(`All ${actions.length} rule link(s) are in sync.`);
}

const cli = Acclimate.createCli("agent-rules:sync")
  .description(
    "Creates or verifies the per-frontend rule links next to every AGENTS.md.",
  )
  .addOption({
    name: "--check",
    description:
      "Only verify the links and exit 1 when any is missing or wrong. Writes nothing.",
    required: false,
    type: "boolean",
    defaultValue: false,
    askIfEmpty: { message: "Check only, without writing any links?" },
  })
  .addExample("pnpm agent-rules:sync --check")
  .addExample("pnpm agent-rules:sync --check=false")
  .action((args) => {
    _run(args.check);
  });

Acclimate.run(cli);
