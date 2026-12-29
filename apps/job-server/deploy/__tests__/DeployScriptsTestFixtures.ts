import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SpawnSyncReturns } from "node:child_process";

const FIXTURES_DIR = fileURLToPath(new URL(".", import.meta.url));
const DEPLOY_FIXTURE_FILES = [
  "deploy-job-server.sh",
  "format-dotenv-entry.mjs",
  "load-deploy-env.sh",
  "render-fly-config.sh",
  "secrets-snapshot.mjs",
  "verify-idle-acceptance.mjs",
  "verify-image-provenance.mjs",
  "output.sh",
  "fly.toml.template",
] as const;

const DEPLOY_DIR = join(FIXTURES_DIR, "..");
const RENDER_SCRIPT = join(DEPLOY_DIR, "render-fly-config.sh");
const DEPLOY_SCRIPT = join(DEPLOY_DIR, "deploy-job-server.sh");

const FLY_ENV = {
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

function _runDeployScript(
  options: Readonly<{
    script: string;
    args: readonly string[];
    env: Readonly<Record<string, string>>;
    cwd?: string;
  }>,
): SpawnSyncReturns<string> {
  return spawnSync(options.script, options.args, {
    encoding: "utf8",
    cwd: options.cwd,
    env: { PATH: process.env.PATH ?? "", NO_COLOR: "1", ...options.env },
  });
}

function _createTempDir(tempDirs: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "job-server-deploy-"));
  tempDirs.push(dir);
  return dir;
}

function _writeEnvFile(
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

function _createFakeFly(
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
  const dir = _createTempDir(options.tempDirs);
  const logPath = join(dir, "fly.log");
  const tokenLogPath = join(dir, "fly-token.log");
  const configCopyPath = join(dir, "rendered-fly.toml");
  const authExitCode = options.authExitCode ?? 0;
  const binDir = _createTempDir(options.tempDirs);
  writeFileSync(join(binDir, "fly"), _buildFakeFlyScript(authExitCode), {
    mode: 0o755,
  });
  return { fakeBin: binDir, logPath, tokenLogPath, configCopyPath };
}

function _runIsolatedGit(
  options: Readonly<{
    cwd: string;
    args: readonly string[];
    pathEnv?: string;
  }>,
): string {
  const result = spawnSync("git", options.args, {
    cwd: options.cwd,
    encoding: "utf8",
    env: {
      PATH: options.pathEnv ?? process.env.PATH ?? "",
      HOME: options.cwd,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_TERMINAL_PROMPT: "0",
    },
  });
  if (result.status !== 0) {
    const detail = result.error?.message ?? result.stderr;
    throw new Error(`git ${options.args.join(" ")} failed: ${detail}`);
  }
  return result.stdout.trim();
}

function _initTempGitRepo(rootDir: string): string {
  _runIsolatedGit({ cwd: rootDir, args: ["init", "-q"] });
  _runIsolatedGit({ cwd: rootDir, args: ["config", "user.name", "Test User"] });
  _runIsolatedGit({
    cwd: rootDir,
    args: ["config", "user.email", "test@example.com"],
  });
  _runIsolatedGit({ cwd: rootDir, args: ["add", "."] });
  _runIsolatedGit({
    cwd: rootDir,
    args: ["commit", "-q", "-m", "initial fixture commit"],
  });
  return _runIsolatedGit({ cwd: rootDir, args: ["rev-parse", "HEAD"] });
}

function _createTwoCommitRepo(tempDirs: string[]): {
  repoDir: string;
  firstSha: string;
  originalBranch: string;
} {
  const repoDir = _createTempDir(tempDirs);
  _runIsolatedGit({ cwd: repoDir, args: ["init", "-q", "-b", "main"] });
  _runIsolatedGit({ cwd: repoDir, args: ["config", "user.name", "Test User"] });
  _runIsolatedGit({
    cwd: repoDir,
    args: ["config", "user.email", "test@example.com"],
  });
  writeFileSync(join(repoDir, "version.txt"), "v1\n");
  _runIsolatedGit({ cwd: repoDir, args: ["add", "."] });
  _runIsolatedGit({ cwd: repoDir, args: ["commit", "-q", "-m", "v1"] });
  const firstSha = _runIsolatedGit({
    cwd: repoDir,
    args: ["rev-parse", "HEAD"],
  });
  writeFileSync(join(repoDir, "version.txt"), "v2\n");
  _runIsolatedGit({ cwd: repoDir, args: ["add", "."] });
  _runIsolatedGit({ cwd: repoDir, args: ["commit", "-q", "-m", "v2"] });
  return { repoDir, firstSha, originalBranch: "main" };
}

function _createDeployCheckoutFixture(
  options: Readonly<{
    tempDirs: string[];
    gitCommit?: boolean;
    dirtyFile?: string;
  }>,
): {
  rootDir: string;
  deployScript: string;
  headSha?: string;
} {
  const rootDir = _createTempDir(options.tempDirs);
  const targetDeployDir = join(rootDir, "apps", "job-server", "deploy");
  mkdirSync(targetDeployDir, { recursive: true });
  DEPLOY_FIXTURE_FILES.forEach((fileName) => {
    const sourcePath = join(DEPLOY_DIR, fileName);
    const targetPath = join(targetDeployDir, fileName);
    copyFileSync(sourcePath, targetPath);
    chmodSync(targetPath, statSync(sourcePath).mode);
  });

  const headSha = options.gitCommit ? _initTempGitRepo(rootDir) : undefined;
  if (options.dirtyFile !== undefined) {
    const dirtyPath = join(rootDir, options.dirtyFile);
    mkdirSync(dirname(dirtyPath), { recursive: true });
    writeFileSync(dirtyPath, "dirty\n");
  }

  return {
    rootDir,
    deployScript: join(targetDeployDir, "deploy-job-server.sh"),
    headSha,
  };
}

/**
 * Runs the deploy wrapper with isolated Git checkouts, environment files, and
 * fake Fly commands.
 */
export const DeployScriptsTestFixtures = {
  /** Absolute path of the job server deploy directory. */
  DEPLOY_DIR,
  /** Absolute path of `render-fly-config.sh`. */
  RENDER_SCRIPT,
  /** Absolute path of `deploy-job-server.sh`. */
  DEPLOY_SCRIPT,
  /** Valid Fly deploy environment used by the deploy script tests. */
  FLY_ENV,
  /** Runs a deploy script with a cleaned environment and captured stdio. */
  runDeployScript: _runDeployScript,
  /** Creates a temp directory and records it for later cleanup. */
  createTempDir: _createTempDir,
  /** Writes a deploy env file from the given key/value map. */
  writeEnvFile: _writeEnvFile,
  /**
   * Writes a fake `fly` binary that logs calls, records token presence, and
   * copies the rendered config. Used by `deploy-job-server.sh` tests.
   */
  createFakeFly: _createFakeFly,
  /**
   * Runs `git` inside a test repo with an allowlisted environment so inherited
   * git hook variables and user git config cannot redirect or pollute commands.
   * Used by deploy and runbook fixture tests that manage temporary git repos.
   */
  runIsolatedGit: _runIsolatedGit,
  /** Creates a clean two-commit temp git repo on `main` for rollback tests. */
  createTwoCommitRepo: _createTwoCommitRepo,
  /**
   * Copies the deploy scripts and template into an isolated temp checkout,
   * optionally creating an initial git commit and a dirty file. Used by deploy
   * tests that exercise repo-root env lookup and git state checks.
   */
  createDeployCheckoutFixture: _createDeployCheckoutFixture,
};
