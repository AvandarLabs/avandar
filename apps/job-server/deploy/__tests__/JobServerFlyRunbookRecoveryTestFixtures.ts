import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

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
    `  node "${JobServerFlyRunbookTestFixtures.PARSE_DOTENV_FIXTURE}" fly >> "${options.stdinLog}" || exit $?`,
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
    `      node "${JobServerFlyRunbookTestFixtures.PARSE_DOTENV_FIXTURE}" godotenv "$arg" >> "${options.envFileLog}" || exit $?`,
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
  JobServerFlyRunbookTestFixtures.writeMockCli({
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

function _installRecoveryClis(options: Readonly<RecoveryCliOptions>): {
  binDir: string;
  argvLog: string;
  payloadLog: string;
  pnpmHeadLog: string;
} {
  const binDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const logDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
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
  JobServerFlyRunbookTestFixtures.writeMockCli({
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
  JobServerFlyRunbookTestFixtures.writeMockCli({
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

function _prettyFlyLogEntry(message: string): string {
  return _makeFlyLogJsonFromOptions({ message });
}

function _makeFlyLogJsonFromOptions(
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

function _makeFlyMachineStatusJsonFromOptions(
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

function _installAcceptanceClis(options: Readonly<AcceptanceCliOptions>): {
  binDir: string;
  argvLog: string;
} {
  const binDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const dataDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const argvLog = join(dataDir, "argv.log");
  const statusPath = join(dataDir, "status.json");
  const logsPath = join(dataDir, "logs.json");
  const imagePath = join(dataDir, "image.json");
  writeFileSync(statusPath, options.machineStatusJson ?? "{}");
  writeFileSync(logsPath, options.logsStream ?? "");
  writeFileSync(imagePath, options.imageShowJson ?? "[]");

  JobServerFlyRunbookTestFixtures.writeMockCli({
    binDir,
    name: "fly",
    scriptBody: _buildAcceptanceFlyScript({
      argvLog,
      statusPath,
      logsPath,
      imagePath,
    }),
  });
  JobServerFlyRunbookTestFixtures.writeMockCli({
    binDir,
    name: "supabase",
    scriptBody: `#!/bin/sh\nprintf "supabase %s\\n" "$*" >> "${argvLog}"\nexit 0\n`,
  });
  JobServerFlyRunbookTestFixtures.writeMockCli({
    binDir,
    name: "curl",
    scriptBody: _buildAcceptanceCurlScript({
      argvLog,
      wakeStatus: options.curlWakeStatus ?? 204,
    }),
  });
  return { binDir, argvLog };
}

function _writePriorSecretFile(
  options: Readonly<{
    tempDirs: string[];
    name: string;
    value: string | Buffer;
  }>,
): string {
  const dir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  chmodSync(dir, 0o700);
  const filePath = join(dir, options.name);
  writeFileSync(filePath, options.value, { mode: 0o600 });
  return filePath;
}

/**
 * Supplies fake CLI responses and prior-value files for runbook recovery and
 * acceptance tests.
 */
export const JobServerFlyRunbookRecoveryTestFixtures = {
  /**
   * Installs fake `fly`, `supabase`, and `pnpm` CLIs that log argv, stdin or
   * `--env-file` payloads, and current `HEAD` for recovery runbook tests.
   */
  installRecoveryClis: _installRecoveryClis,
  /** Formats a single pretty-printed `fly logs --json` LogEntry object. */
  prettyFlyLogEntry: _prettyFlyLogEntry,
  /**
   * Formats a pretty-printed `fly logs --json` LogEntry with optional
   * timestamp, level, and Fly event provider metadata for cycle-scoped
   * acceptance tests.
   */
  makeFlyLogJsonFromOptions: _makeFlyLogJsonFromOptions,
  /** Builds an upstream-shaped `fly machine status --json` test payload. */
  makeFlyMachineStatusJsonFromOptions: _makeFlyMachineStatusJsonFromOptions,
  /**
   * Installs fake `fly`, `supabase`, and `curl` CLIs serving synthetic JSON for
   * runbook acceptance, provenance, and maintenance tests.
   */
  installAcceptanceClis: _installAcceptanceClis,
  /**
   * Writes exact prior-secret bytes into a `0600` file inside a `0700` temp dir
   * without appending a trailing newline. Used by recovery runbook tests.
   */
  writePriorSecretFile: _writePriorSecretFile,
};
