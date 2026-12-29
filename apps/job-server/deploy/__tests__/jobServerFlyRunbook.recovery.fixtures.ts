/** Shared fake CLI and git repo helpers for Fly runbook recovery tests. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createTempDir, runIsolatedGit } from "./deployScripts.fixtures";
import { PARSE_DOTENV_FIXTURE, writeMockCli } from "./jobServerFlyRunbook.fixtures";

export { runIsolatedGit };

/** Options for installing fake `fly`, `supabase`, and `pnpm` recovery CLIs. */
export type RecoveryCliOptions = {
  tempDirs: string[];
  flyListOut?: string;
  flyListRc?: number;
  flyImportRc?: number;
  flyMachineListOut?: string;
  flyMachineListRc?: number;
  supabaseListOut?: string;
  supabaseListRc?: number;
  supabaseSetRc?: number;
  supabaseUnsetRc?: number;
  pnpmRc?: number;
};

type FlyRecoveryScriptOptions = {
  argvLog: string;
  stdinLog: string;
  listPath: string;
  listRc: number;
  importRc: number;
  machineListPath: string;
  machineListRc: number;
};

type SupabaseRecoveryScriptOptions = {
  argvLog: string;
  envFileLog: string;
  listPath: string;
  listRc: number;
  setRc: number;
  unsetRc: number;
};

function _buildFlyRecoveryScript(
  options: Readonly<FlyRecoveryScriptOptions>,
): string {
  return [
    "#!/bin/sh",
    `printf "fly %s\\n" "$*" >> "${options.argvLog}"`,
    'if [ "$1" = "secrets" ] && [ "$2" = "list" ]; then',
    `  cat "${options.listPath}"`,
    `  exit ${options.listRc}`,
    "fi",
    'if [ "$1" = "secrets" ] && [ "$2" = "import" ]; then',
    `  node "${PARSE_DOTENV_FIXTURE}" fly >> "${options.stdinLog}" || exit $?`,
    `  exit ${options.importRc}`,
    "fi",
    'if [ "$1" = "machine" ] && [ "$2" = "list" ]; then',
    `  cat "${options.machineListPath}"`,
    `  exit ${options.machineListRc}`,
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
    `  cat "${options.listPath}"`,
    `  exit ${options.listRc}`,
    "fi",
    'if [ "$1" = "secrets" ] && [ "$2" = "set" ]; then',
    '  prev=""',
    '  for arg in "$@"; do',
    '    if [ "$prev" = "--env-file" ]; then',
    `      node "${PARSE_DOTENV_FIXTURE}" godotenv "$arg" >> "${options.envFileLog}" || exit $?`,
    "    fi",
    '    prev="$arg"',
    "  done",
    `  exit ${options.setRc}`,
    "fi",
    'if [ "$1" = "secrets" ] && [ "$2" = "unset" ]; then',
    `  exit ${options.unsetRc}`,
    "fi",
    "exit 0",
    "",
  ].join("\n");
}

type InstallFlyRecoveryOptions = {
  binDir: string;
  logDir: string;
  argvLog: string;
  payloadLog: string;
  cliOptions: Readonly<RecoveryCliOptions>;
};

function _installFlyRecoveryCli(
  options: Readonly<InstallFlyRecoveryOptions>,
): void {
  const { binDir, logDir, argvLog, payloadLog, cliOptions } = options;
  const listPath = join(logDir, "fly-list.out");
  const machineListPath = join(logDir, "fly-machines.out");
  writeFileSync(listPath, cliOptions.flyListOut ?? "[]");
  writeFileSync(machineListPath, cliOptions.flyMachineListOut ?? "[]");
  writeMockCli({
    binDir,
    name: "fly",
    scriptBody: _buildFlyRecoveryScript({
      argvLog,
      stdinLog: payloadLog,
      listPath,
      listRc: cliOptions.flyListRc ?? 0,
      importRc: cliOptions.flyImportRc ?? 0,
      machineListPath,
      machineListRc: cliOptions.flyMachineListRc ?? 0,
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
  const supabaseListPath = join(logDir, "supabase-list.out");
  writeFileSync(supabaseListPath, options.supabaseListOut ?? "[]");

  _installFlyRecoveryCli({
    binDir,
    logDir,
    argvLog,
    payloadLog,
    cliOptions: options,
  });
  writeMockCli({
    binDir,
    name: "supabase",
    scriptBody: _buildSupabaseRecoveryScript({
      argvLog,
      envFileLog: payloadLog,
      listPath: supabaseListPath,
      listRc: options.supabaseListRc ?? 0,
      setRc: options.supabaseSetRc ?? 0,
      unsetRc: options.supabaseUnsetRc ?? 0,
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
  events?: ReadonlyArray<Record<string, unknown>>;
};

/** Formats a single pretty-printed `fly logs --json` LogEntry object. */
export function prettyFlyLogEntry(message: string): string {
  return buildFlyLogEntry({ message });
}

/**
 * Formats a pretty-printed `fly logs --json` LogEntry with optional timestamp,
 * level, and Fly event provider metadata for cycle-scoped acceptance tests.
 */
export function buildFlyLogEntry(
  options: Readonly<{
    message: string;
    timestamp?: string;
    level?: string;
    provider?: string;
  }>,
): string {
  const meta: Record<string, unknown> = { instance: "mach-01", region: "iad" };
  if (options.provider !== undefined) {
    meta.Event = { Provider: options.provider };
  }
  return JSON.stringify(
    {
      level: options.level ?? "info",
      instance: "mach-01",
      message: options.message,
      region: "iad",
      timestamp: options.timestamp ?? "2026-12-29T08:00:00.000Z",
      meta,
    },
    undefined,
    4,
  );
}

function _buildExitRequest(
  options: Readonly<MachineStatusOptions>,
): Record<string, unknown> {
  // `JSON.stringify` omits the fields left `undefined`.
  return {
    exit_event: {
      exited_at: "2026-12-29T08:00:00Z",
      exit_code: options.exitCode !== 0 ? options.exitCode : undefined,
      oom_killed: options.oomKilled === true ? true : undefined,
    },
    restart_count:
      options.restartCount !== 0 ? options.restartCount : undefined,
  };
}

/** Builds an upstream-shaped `fly machine status --json` test payload. */
export function buildFlyMachineStatus(
  options: Readonly<MachineStatusOptions> = {},
): string {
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
    events: options.events ?? [
      {
        id: "evt-0",
        type: "start",
        status: "started",
        source: "flyd",
        timestamp: 1798530900000,
      },
      {
        id: "evt-1",
        type: "exit",
        status: "stopped",
        source: "flyd",
        timestamp: 1798531200000,
        request: _buildExitRequest(options),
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

function _buildAcceptanceCurlScript(
  options: Readonly<{ argvLog: string; wakeStatus: number }>,
): string {
  return `#!/bin/sh
printf "curl %s\\n" "$*" >> "${options.argvLog}"
case " $* " in
  *"/functions/v1/jobs/wake"*)
    printf "${options.wakeStatus}\\n"
    ;;
  *)
    printf '{"status":"ok"}\\n'
    ;;
esac
exit 0
`;
}

/** Options for installing synthetic acceptance and verification mock CLIs. */
export type AcceptanceCliOptions = {
  tempDirs: string[];
  machineStatusJson?: string;
  logsStream?: string;
  imageShowJson?: string;
  curlWakeStatus?: number;
};

/**
 * Installs fake `fly`, `supabase`, and `curl` CLIs serving synthetic JSON for
 * runbook acceptance, provenance, and maintenance tests.
 */
export function installAcceptanceClis(
  options: Readonly<AcceptanceCliOptions>,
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
    scriptBody: _buildAcceptanceCurlScript({
      argvLog,
      wakeStatus: options.curlWakeStatus ?? 204,
    }),
  });
  return { binDir, argvLog };
}
