/** Shared fake CLI and git repo helpers for Fly runbook recovery tests. */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createTempDir } from "./deployScripts.fixtures";
import { writeMockCli } from "./jobServerFlyRunbook.fixtures";

/** Options for installing fake `fly`, `supabase`, and `pnpm` recovery CLIs. */
export type RecoveryCliOptions = {
  tempDirs: string[];
  flyListOut?: string;
  flyListRc?: number;
  flyImportRc?: number;
  flyMachineListOut?: string;
  supabaseListOut?: string;
  supabaseListRc?: number;
  supabaseSetRc?: number;
  pnpmRc?: number;
};

type FlyRecoveryScriptOptions = {
  argvLog: string;
  stdinLog: string;
  listOut: string;
  listRc: number;
  importRc: number;
  machineListOut: string;
};

type SupabaseRecoveryScriptOptions = {
  argvLog: string;
  envFileLog: string;
  listOut: string;
  listRc: number;
  setRc: number;
};

function _buildFlyRecoveryScript(
  options: Readonly<FlyRecoveryScriptOptions>,
): string {
  return [
    "#!/bin/sh",
    `printf "fly %s\\n" "$*" >> "${options.argvLog}"`,
    'if [ "$1" = "secrets" ] && [ "$2" = "list" ]; then',
    `  printf "%b" "${options.listOut}"`,
    `  exit ${options.listRc}`,
    "fi",
    'if [ "$1" = "secrets" ] && [ "$2" = "import" ]; then',
    `  cat >> "${options.stdinLog}"`,
    `  exit ${options.importRc}`,
    "fi",
    'if [ "$1" = "machine" ] && [ "$2" = "list" ]; then',
    `  printf "%b" "${options.machineListOut}"`,
    "  exit 0",
    "fi",
    "exit 0",
    "",
  ].join("\n");
}

function _buildSupabaseRecoveryScript(
  options: Readonly<SupabaseRecoveryScriptOptions>,
): string {
  return [
    "#!/bin/sh",
    `printf "supabase %s\\n" "$*" >> "${options.argvLog}"`,
    'if [ "$1" = "secrets" ] && [ "$2" = "list" ]; then',
    `  printf "%b" "${options.listOut}"`,
    `  exit ${options.listRc}`,
    "fi",
    'if [ "$1" = "secrets" ] && [ "$2" = "set" ]; then',
    '  prev=""',
    '  for arg in "$@"; do',
    '    if [ "$prev" = "--env-file" ]; then',
    `      cat "$arg" >> "${options.envFileLog}"`,
    "    fi",
    '    prev="$arg"',
    "  done",
    `  exit ${options.setRc}`,
    "fi",
    "exit 0",
    "",
  ].join("\n");
}

/**
 * Installs fake `fly`, `supabase`, and `pnpm` CLIs that log argv, stdin or
 * `--env-file` payloads, and current `HEAD` for recovery runbook tests.
 */
export function installRecoveryClis(options: Readonly<RecoveryCliOptions>): {
  binDir: string;
  argvLog: string;
  payloadLog: string;
  pnpmHeadLog: string;
} {
  const binDir = createTempDir(options.tempDirs);
  const logDir = createTempDir(options.tempDirs);
  const argvLog = join(logDir, "argv.log");
  const payloadLog = join(logDir, "payload.log");
  const pnpmHeadLog = join(logDir, "pnpm-head.log");

  writeMockCli({
    binDir,
    name: "fly",
    scriptBody: _buildFlyRecoveryScript({
      argvLog,
      stdinLog: payloadLog,
      listOut: options.flyListOut ?? "",
      listRc: options.flyListRc ?? 0,
      importRc: options.flyImportRc ?? 0,
      machineListOut: options.flyMachineListOut ?? "",
    }),
  });
  writeMockCli({
    binDir,
    name: "supabase",
    scriptBody: _buildSupabaseRecoveryScript({
      argvLog,
      envFileLog: payloadLog,
      listOut: options.supabaseListOut ?? "",
      listRc: options.supabaseListRc ?? 0,
      setRc: options.supabaseSetRc ?? 0,
    }),
  });
  writeMockCli({
    binDir,
    name: "pnpm",
    scriptBody: [
      "#!/bin/sh",
      `printf "pnpm %s\\n" "$*" >> "${argvLog}"`,
      `git rev-parse HEAD >> "${pnpmHeadLog}"`,
      `exit ${options.pnpmRc ?? 0}`,
      "",
    ].join("\n"),
  });

  return { binDir, argvLog, payloadLog, pnpmHeadLog };
}

/** Runs `git` inside an isolated test repo without global git config. */
export function runIsolatedGit(
  options: Readonly<{ cwd: string; args: readonly string[] }>,
): string {
  const res = spawnSync("git", options.args, {
    cwd: options.cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
    },
  });
  if (res.status !== 0) {
    throw new Error(`git ${options.args.join(" ")} failed: ${res.stderr}`);
  }
  return res.stdout.trim();
}

/** Creates a clean two-commit temp git repo on `main` for rollback tests. */
export function createTwoCommitRepo(tempDirs: string[]): {
  repoDir: string;
  firstSha: string;
  originalBranch: string;
} {
  const repoDir = createTempDir(tempDirs);
  runIsolatedGit({ cwd: repoDir, args: ["init", "-q", "-b", "main"] });
  runIsolatedGit({ cwd: repoDir, args: ["config", "user.name", "Test User"] });
  runIsolatedGit({
    cwd: repoDir,
    args: ["config", "user.email", "test@example.com"],
  });
  writeFileSync(join(repoDir, "version.txt"), "v1\n");
  runIsolatedGit({ cwd: repoDir, args: ["add", "."] });
  runIsolatedGit({ cwd: repoDir, args: ["commit", "-q", "-m", "v1"] });
  const firstSha = runIsolatedGit({
    cwd: repoDir,
    args: ["rev-parse", "HEAD"],
  });
  writeFileSync(join(repoDir, "version.txt"), "v2\n");
  runIsolatedGit({ cwd: repoDir, args: ["add", "."] });
  runIsolatedGit({ cwd: repoDir, args: ["commit", "-q", "-m", "v2"] });
  return { repoDir, firstSha, originalBranch: "main" };
}
