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

function _installFlyRecoveryCli(
  options: Readonly<{
    binDir: string;
    argvLog: string;
    payloadLog: string;
    cliOptions: Readonly<RecoveryCliOptions>;
  }>,
): void {
  const { binDir, argvLog, payloadLog, cliOptions } = options;
  writeMockCli({
    binDir,
    name: "fly",
    scriptBody: _buildFlyRecoveryScript({
      argvLog,
      stdinLog: payloadLog,
      listOut: cliOptions.flyListOut ?? "",
      listRc: cliOptions.flyListRc ?? 0,
      importRc: cliOptions.flyImportRc ?? 0,
      machineListOut: cliOptions.flyMachineListOut ?? "",
    }),
  });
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

  _installFlyRecoveryCli({ binDir, argvLog, payloadLog, cliOptions: options });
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

/** Options for synthesizing `fly machine status --json` test payloads. */
export type MachineStatusOptions = {
  state?: string;
  cordoned?: boolean;
  exitCode?: number;
  oomKilled?: boolean;
  restartCount?: number;
  revision?: string;
};

/** Formats a single pretty-printed `fly logs --json` LogEntry object. */
export function prettyFlyLogEntry(message: string): string {
  return JSON.stringify(
    {
      level: "info",
      instance: "mach-01",
      message,
      region: "iad",
      timestamp: "2026-12-29T08:00:00.000Z",
      meta: { instance: "mach-01", region: "iad" },
    },
    undefined,
    4,
  );
}

/** Builds an upstream-shaped `fly machine status --json` test payload. */
export function buildFlyMachineStatus(
  options: Readonly<MachineStatusOptions> = {},
): string {
  const exitEvent: Record<string, unknown> = {
    exited_at: "2026-12-29T08:00:00Z",
  };
  if (options.exitCode !== undefined && options.exitCode !== 0) {
    exitEvent.exit_code = options.exitCode;
  }
  if (options.oomKilled === true) {
    exitEvent.oom_killed = true;
  }
  const request: Record<string, unknown> = { exit_event: exitEvent };
  if (options.restartCount !== undefined && options.restartCount !== 0) {
    request.restart_count = options.restartCount;
  }
  return JSON.stringify({
    id: "mach-01",
    state: options.state ?? "stopped",
    region: "iad",
    cordoned: options.cordoned ?? false,
    image_ref: {
      registry: "registry.fly.io",
      repository: "example-job-server",
      tag: "deployment-01",
      digest: "sha256:abc123",
      labels: {
        "org.opencontainers.image.revision":
          options.revision ?? "0123456789abcdef0123456789abcdef01234567",
      },
    },
    events: [
      {
        id: "evt-1",
        type: "exit",
        status: "stopped",
        source: "flyd",
        timestamp: 1798531200000,
        request,
      },
    ],
  });
}

function _buildAcceptanceFlyScript(
  options: Readonly<{
    argvLog: string;
    statusPath: string;
    logsPath: string;
    imagePath: string;
  }>,
): string {
  return [
    "#!/bin/sh",
    `printf "fly %s\\n" "$*" >> "${options.argvLog}"`,
    'if [ "$1" = "machine" ] && [ "$2" = "status" ]; then',
    `  cat "${options.statusPath}"`,
    "  exit 0",
    "fi",
    'if [ "$1" = "logs" ]; then',
    `  cat "${options.logsPath}"`,
    "  exit 0",
    "fi",
    'if [ "$1" = "image" ] && [ "$2" = "show" ]; then',
    `  cat "${options.imagePath}"`,
    "  exit 0",
    "fi",
    "exit 0",
    "",
  ].join("\n");
}

/**
 * Installs fake `fly`, `supabase`, and `curl` CLIs serving synthetic JSON for
 * runbook acceptance, provenance, and maintenance tests.
 */
export function installAcceptanceClis(
  options: Readonly<{
    tempDirs: string[];
    machineStatusJson?: string;
    logsStream?: string;
    imageShowJson?: string;
  }>,
): { binDir: string; argvLog: string } {
  const binDir = createTempDir(options.tempDirs);
  const dataDir = createTempDir(options.tempDirs);
  const argvLog = join(dataDir, "argv.log");
  const statusPath = join(dataDir, "status.json");
  const logsPath = join(dataDir, "logs.json");
  const imagePath = join(dataDir, "image.json");
  writeFileSync(statusPath, options.machineStatusJson ?? "{}");
  writeFileSync(logsPath, options.logsStream ?? "");
  writeFileSync(imagePath, options.imageShowJson ?? "[]");

  writeMockCli({
    binDir,
    name: "fly",
    scriptBody: _buildAcceptanceFlyScript({
      argvLog,
      statusPath,
      logsPath,
      imagePath,
    }),
  });
  writeMockCli({
    binDir,
    name: "supabase",
    scriptBody: `#!/bin/sh\nprintf "supabase %s\\n" "$*" >> "${argvLog}"\nexit 0\n`,
  });
  writeMockCli({
    binDir,
    name: "curl",
    scriptBody: `#!/bin/sh\nprintf "curl %s\\n" "$*" >> "${argvLog}"\nprintf '{"status":"ok"}\\n'\nexit 0\n`,
  });
  return { binDir, argvLog };
}
