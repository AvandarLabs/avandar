import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SpawnSyncReturns } from "node:child_process";

const FIXTURES_DIR = fileURLToPath(new URL(".", import.meta.url));

/** Absolute path of the job server deploy directory. */
export const DEPLOY_DIR = join(FIXTURES_DIR, "..");
/** Absolute path of `render-fly-config.sh`. */
export const RENDER_SCRIPT = join(DEPLOY_DIR, "render-fly-config.sh");
/** Absolute path of `deploy-job-server.sh`. */
export const DEPLOY_SCRIPT = join(DEPLOY_DIR, "deploy-job-server.sh");

/** Valid Fly deploy environment used by the deploy script tests. */
export const FLY_ENV = {
  /** Fly app name written into the rendered config. */
  FLY_APP_NAME: "example-job-server",
  /** Fly primary region written into the rendered config. */
  FLY_PRIMARY_REGION: "iad",
  /** Fly VM size written into the rendered config. */
  FLY_VM_SIZE: "shared-cpu-1x",
  /** Fly VM memory written into the rendered config. */
  FLY_VM_MEMORY: "512mb",
  /** Idle exit delay written into the rendered config. */
  JOB_SERVER_IDLE_EXIT_MS: "300000",
};

/** Runs a deploy script with a cleaned environment and captured stdio. */
export function runDeployScript(
  options: Readonly<{
    script: string;
    args: readonly string[];
    env: Readonly<Record<string, string>>;
  }>,
): SpawnSyncReturns<string> {
  return spawnSync(options.script, options.args, {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", NO_COLOR: "1", ...options.env },
  });
}

/** Creates a temp directory and records it for later cleanup. */
export function createTempDir(tempDirs: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "job-server-deploy-"));
  tempDirs.push(dir);
  return dir;
}

/** Writes a deploy env file from the given key/value map. */
export function writeEnvFile(
  options: Readonly<{
    dir: string;
    fileName: string;
    values: Readonly<Record<string, string>>;
  }>,
): string {
  const envFile = join(options.dir, options.fileName);
  const content = Object.entries(options.values)
    .map(([name, value]) => {
      const formatted = value.includes(" ") ? `"${value}"` : value;
      return `${name}=${formatted}`;
    })
    .join("\n");
  writeFileSync(envFile, `${content}\n`);
  return envFile;
}

function _shellEnvStateLines(
  options: Readonly<{ varName: string; target: string }>,
): string[] {
  return [
    `if [ -n "\${${options.varName}+x}" ]; then`,
    `  ${options.target}="set:\${${options.varName}}"`,
    "else",
    `  ${options.target}="unset"`,
    "fi",
  ];
}

function _buildFakeFlyScript(authExitCode: number): string {
  return [
    "#!/bin/sh",
    'printf "%s\\n" "$*" >> "$FAKE_FLY_LOG"',
    ..._shellEnvStateLines({
      varName: "FLY_API_TOKEN",
      target: "api_state",
    }),
    ..._shellEnvStateLines({
      varName: "FLY_ACCESS_TOKEN",
      target: "access_state",
    }),
    ..._shellEnvStateLines({
      varName: "FLYCTL_INTERNAL_ACCESS_TOKEN_FILE",
      target: "token_file_state",
    }),
    ..._shellEnvStateLines({
      varName: "FLY_CONFIG_DIR",
      target: "config_dir_state",
    }),
    'printf "api=%s\\taccess=%s\\ttoken_file=%s\\tconfig_dir=%s\\n" \\',
    '  "$api_state" "$access_state" "$token_file_state" \\',
    '  "$config_dir_state" >> "$FAKE_FLY_TOKEN_LOG"',
    'if [ "$1" = "auth" ]; then',
    `  exit ${authExitCode}`,
    "fi",
    'prev=""',
    'for arg in "$@"; do',
    '  if [ "$prev" = "--config" ]; then',
    '    cp "$arg" "$FAKE_FLY_CONFIG_COPY"',
    "  fi",
    '  prev="$arg"',
    "done",
    "exit 0",
    "",
  ].join("\n");
}

/**
 * Writes a fake `fly` binary that logs calls, records token presence, and
 * copies the rendered config. Used by `deploy-job-server.sh` tests.
 */
export function createFakeFly(
  options: Readonly<{
    tempDirs: string[];
    authExitCode?: number;
  }>,
): {
  fakeBin: string;
  logPath: string;
  tokenLogPath: string;
  configCopyPath: string;
} {
  const dir = createTempDir(options.tempDirs);
  const logPath = join(dir, "fly.log");
  const tokenLogPath = join(dir, "fly-token.log");
  const configCopyPath = join(dir, "rendered-fly.toml");
  const authExitCode = options.authExitCode ?? 0;
  const binDir = createTempDir(options.tempDirs);
  writeFileSync(join(binDir, "fly"), _buildFakeFlyScript(authExitCode), {
    mode: 0o755,
  });
  return { fakeBin: binDir, logPath, tokenLogPath, configCopyPath };
}
