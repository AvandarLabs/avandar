/**
 * Behavioral tests for the job server Fly config template, renderer, and
 * deploy script.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { SpawnSyncReturns } from "node:child_process";

const DEPLOY_DIR = fileURLToPath(new URL(".", import.meta.url));
const RENDER_SCRIPT = join(DEPLOY_DIR, "render-fly-config.sh");
const DEPLOY_SCRIPT = join(DEPLOY_DIR, "deploy-job-server.sh");

const FLY_ENV = {
  FLY_APP_NAME: "example-job-server",
  FLY_PRIMARY_REGION: "iad",
  FLY_VM_SIZE: "shared-cpu-1x",
  FLY_VM_MEMORY: "512mb",
  JOB_SERVER_IDLE_EXIT_MS: "300000",
};

function _run(options: {
  script: string;
  args: string[];
  env: Record<string, string>;
}): SpawnSyncReturns<string> {
  return spawnSync(options.script, options.args, {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", NO_COLOR: "1", ...options.env },
  });
}

function _createTempDir(tempDirs: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "job-server-deploy-"));
  tempDirs.push(dir);
  return dir;
}

function _writeEnvFile(options: {
  dir: string;
  fileName: string;
  values: Record<string, string>;
}): string {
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

function _createFakeFly(options: {
  tempDirs: string[];
  authExitCode?: number;
}): {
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
  const fakeFlyScript = [
    "#!/bin/sh",
    'printf "%s\\n" "$*" >> "$FAKE_FLY_LOG"',
    'if [ -n "${FLY_API_TOKEN+x}" ]; then',
    '  printf "set:%s\\n" "$FLY_API_TOKEN" >> "$FAKE_FLY_TOKEN_LOG"',
    "else",
    '  printf "unset\\n" >> "$FAKE_FLY_TOKEN_LOG"',
    "fi",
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
  writeFileSync(join(binDir, "fly"), fakeFlyScript, { mode: 0o755 });
  return { fakeBin: binDir, logPath, tokenLogPath, configCopyPath };
}

describe("render-fly-config.sh", () => {
  it("fills every placeholder from the environment with expected Fly settings", () => {
    const result = _run({ script: RENDER_SCRIPT, args: [], env: FLY_ENV });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('app = "example-job-server"');
    expect(result.stdout).toContain('primary_region = "iad"');
    expect(result.stdout).toContain('size = "shared-cpu-1x"');
    expect(result.stdout).toContain('memory = "512mb"');
    expect(result.stdout).toContain('JOB_SERVER_IDLE_EXIT_MS = "300000"');
    expect(result.stdout).toContain('auto_stop_machines = "off"');
    expect(result.stdout).toContain("auto_start_machines = true");
    expect(result.stdout).toContain("min_machines_running = 0");
    expect(result.stdout).toContain('kill_signal = "SIGTERM"');
    expect(result.stdout).toContain('kill_timeout = "30s"');
    expect(result.stdout).toContain('policy = "on-failure"');
    expect(result.stdout).toContain("retries = 10");
    expect(result.stdout).toContain('processes = ["app"]');
    expect(result.stdout).toContain("internal_port = 8790");
    expect(result.stdout).toContain("force_https = true");
    expect(result.stdout).toContain('path = "/healthz"');
    expect(result.stdout).not.toContain("${");
  });

  it("fails naming the missing variable when one variable is unset", () => {
    const { FLY_APP_NAME: _omitted, ...env } = FLY_ENV;

    const result = _run({ script: RENDER_SCRIPT, args: [], env });

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("❌");
    expect(result.stderr).toContain("FLY_APP_NAME");
    expect(result.stderr).toMatch(/\n {2}⚠️ /);
  });

  it("fails naming all missing or whitespace-only variables", () => {
    const { FLY_APP_NAME: _omitted, ...rest } = FLY_ENV;
    const env = {
      ...rest,
      FLY_PRIMARY_REGION: "   ",
      JOB_SERVER_IDLE_EXIT_MS: "\t ",
    };

    const result = _run({ script: RENDER_SCRIPT, args: [], env });

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("❌");
    expect(result.stderr).toContain("FLY_APP_NAME");
    expect(result.stderr).toContain("FLY_PRIMARY_REGION");
    expect(result.stderr).toContain("JOB_SERVER_IDLE_EXIT_MS");
    expect(result.stderr).toMatch(/\n {2}⚠️ /);
  });

  it.each([
    { variable: "FLY_APP_NAME", value: " example-job-server" },
    { variable: "FLY_APP_NAME", value: "example-job-server " },
    { variable: "FLY_APP_NAME", value: 'bad"quote' },
    { variable: "FLY_APP_NAME", value: "line1\nline2" },
    { variable: "FLY_APP_NAME", value: "Example-App" },
    { variable: "FLY_APP_NAME", value: "example app" },
    { variable: "FLY_PRIMARY_REGION", value: "IAD" },
    { variable: "FLY_PRIMARY_REGION", value: "us-east" },
    { variable: "FLY_PRIMARY_REGION", value: "ia" },
    { variable: "FLY_PRIMARY_REGION", value: "iad1" },
    { variable: "FLY_PRIMARY_REGION", value: "iad\nord" },
    { variable: "FLY_VM_SIZE", value: "shared cpu 1x" },
    { variable: "FLY_VM_SIZE", value: "Shared-CPU-1x" },
    { variable: "FLY_VM_SIZE", value: 'shared"1x' },
    { variable: "FLY_VM_MEMORY", value: "512" },
    { variable: "FLY_VM_MEMORY", value: "0mb" },
    { variable: "FLY_VM_MEMORY", value: "512tb" },
    { variable: "FLY_VM_MEMORY", value: "512MB" },
    { variable: "FLY_VM_MEMORY", value: " 512mb" },
  ])("rejects malformed $variable value $value", ({ variable, value }) => {
    const result = _run({
      script: RENDER_SCRIPT,
      args: [],
      env: { ...FLY_ENV, [variable]: value },
    });

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("❌");
    expect(result.stderr).toContain(variable);
    expect(result.stderr).toMatch(/\n {2}⚠️ /);
  });

  it.each([
    "0",
    "-100",
    "300.5",
    "300s",
    "01000",
    "2147483648",
    "99999999999999999999",
    "300000\n1",
    " 300000",
  ])("rejects out-of-bounds or malformed JOB_SERVER_IDLE_EXIT_MS %s", (value) => {
    const result = _run({
      script: RENDER_SCRIPT,
      args: [],
      env: { ...FLY_ENV, JOB_SERVER_IDLE_EXIT_MS: value },
    });

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("❌");
    expect(result.stderr).toContain("JOB_SERVER_IDLE_EXIT_MS");
    expect(result.stderr).toMatch(/\n {2}⚠️ /);
  });

  it.each(["1", "300000", "2147483647"])(
    "accepts valid JOB_SERVER_IDLE_EXIT_MS %s",
    (value) => {
      const result = _run({
        script: RENDER_SCRIPT,
        args: [],
        env: { ...FLY_ENV, JOB_SERVER_IDLE_EXIT_MS: value },
      });

      expect(result.status).toBe(0);
      expect(result.stdout).toContain(`JOB_SERVER_IDLE_EXIT_MS = "${value}"`);
    },
  );

  it.each([["-h"], ["--help"]])(
    "prints help for %s without reading the environment",
    (flag) => {
      const result = _run({ script: RENDER_SCRIPT, args: [flag], env: {} });

      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(/Usage:/);
    },
  );

  it.each([
    [["--unknown"]],
    [[""]],
    [["--help", "extra"]],
    [["-h", "foo"]],
    [["foo", "--help"]],
  ])("rejects invalid or extra args %j with exit code 2", (args) => {
    const result = _run({ script: RENDER_SCRIPT, args, env: FLY_ENV });

    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(/Usage:/);
  });

  it("keeps no deployment-specific details in the template", () => {
    const template = readFileSync(
      join(DEPLOY_DIR, "fly.toml.template"),
      "utf8",
    );

    expect(template).not.toMatch(/avandar/i);
  });
});

describe("deploy-job-server.sh", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  it.each([["-h"], ["--help"]])(
    "prints help for %s naming env file and deploy commands without calling fly",
    (flag) => {
      const fakeFly = _createFakeFly({ tempDirs });
      const result = _run({
        script: DEPLOY_SCRIPT,
        args: [flag],
        env: {
          PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
          FAKE_FLY_LOG: fakeFly.logPath,
          FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
          FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
        },
      });

      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(/Usage:/);
      expect(result.stdout).toContain(".env.job-server.<environment>");
      expect(result.stdout).toContain("pnpm deploy:job-server staging");
      expect(result.stdout).toContain("pnpm deploy:job-server production");
      expect(existsSync(fakeFly.logPath)).toBe(false);
    },
  );

  it.each([
    [[]],
    [[""]],
    [["demo"]],
    [["staging", "extra"]],
    [["staging", "--help"]],
    [["--help", "staging"]],
    [["-h", "production"]],
    [["--help", "--help"]],
  ])("refuses invalid arguments %j with exit code 2 without invoking fly", (args) => {
    const fakeFly = _createFakeFly({ tempDirs });
    const result = _run({
      script: DEPLOY_SCRIPT,
      args,
      env: {
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/Usage:/);
    expect(existsSync(fakeFly.logPath)).toBe(false);
  });

  it.each(["staging", "production"])(
    "fails with a recovery hint when the %s env file is missing without invoking fly",
    (environment) => {
      const emptyDir = _createTempDir(tempDirs);
      const fakeFly = _createFakeFly({ tempDirs });

      const result = _run({
        script: DEPLOY_SCRIPT,
        args: [environment],
        env: {
          AVA_JOB_SERVER_DEPLOY_ENV_FILE: join(
            emptyDir,
            `.env.job-server.${environment}`,
          ),
          PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
          FAKE_FLY_LOG: fakeFly.logPath,
          FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
          FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
        },
      });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("❌");
      expect(result.stderr).toMatch(
        /\n {2}⚠️ .*\.env\.job-server\.deploy\.example/,
      );
      expect(existsSync(fakeFly.logPath)).toBe(false);
    },
  );

  it.each([
    {
      label: "a missing variable",
      values: {
        FLY_PRIMARY_REGION: "iad",
        FLY_VM_SIZE: "shared-cpu-1x",
        FLY_VM_MEMORY: "512mb",
        JOB_SERVER_IDLE_EXIT_MS: "300000",
      },
      expectedVariable: "FLY_APP_NAME",
    },
    {
      label: "a malformed FLY_APP_NAME",
      values: { ...FLY_ENV, FLY_APP_NAME: "Bad App" },
      expectedVariable: "FLY_APP_NAME",
    },
    {
      label: "an out-of-bounds JOB_SERVER_IDLE_EXIT_MS",
      values: { ...FLY_ENV, JOB_SERVER_IDLE_EXIT_MS: "2147483648" },
      expectedVariable: "JOB_SERVER_IDLE_EXIT_MS",
    },
  ])(
    "validates config before invoking fly when env file has $label",
    ({ values, expectedVariable }) => {
      const dir = _createTempDir(tempDirs);
      const envFile = _writeEnvFile({
        dir,
        fileName: ".env.job-server.staging",
        values,
      });
      const fakeFly = _createFakeFly({ tempDirs, authExitCode: 1 });

      const result = _run({
        script: DEPLOY_SCRIPT,
        args: ["staging"],
        env: {
          AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
          PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
          FAKE_FLY_LOG: fakeFly.logPath,
          FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
          FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
        },
      });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("❌");
      expect(result.stderr).toContain(expectedVariable);
      expect(existsSync(fakeFly.logPath)).toBe(false);
    },
  );

  it("ignores conflicting inherited config vars and does not leak inherited FLY_API_TOKEN", () => {
    const dir = _createTempDir(tempDirs);
    const fileEnv = {
      FLY_APP_NAME: "example-job-server-staging",
      FLY_PRIMARY_REGION: "iad",
      FLY_VM_SIZE: "shared-cpu-1x",
      FLY_VM_MEMORY: "512mb",
      JOB_SERVER_IDLE_EXIT_MS: "300000",
    };
    const envFile = _writeEnvFile({
      dir,
      fileName: ".env.job-server.staging",
      values: fileEnv,
    });
    const fakeFly = _createFakeFly({ tempDirs });

    const result = _run({
      script: DEPLOY_SCRIPT,
      args: ["staging"],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        FLY_APP_NAME: "inherited-other-app",
        FLY_PRIMARY_REGION: "ord",
        FLY_VM_SIZE: "performance-2x",
        FLY_VM_MEMORY: "4gb",
        JOB_SERVER_IDLE_EXIT_MS: "900000",
        FLY_API_TOKEN: "synthetic-inherited-token",
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(0);
    const flyCalls = readFileSync(fakeFly.logPath, "utf8");
    expect(flyCalls).toContain("--app example-job-server-staging");
    expect(flyCalls).not.toContain("inherited-other-app");

    const renderedConfig = readFileSync(fakeFly.configCopyPath, "utf8");
    expect(renderedConfig).toContain('app = "example-job-server-staging"');
    expect(renderedConfig).toContain('primary_region = "iad"');
    expect(renderedConfig).toContain('size = "shared-cpu-1x"');
    expect(renderedConfig).toContain('memory = "512mb"');
    expect(renderedConfig).toContain('JOB_SERVER_IDLE_EXIT_MS = "300000"');

    const tokenLog = readFileSync(fakeFly.tokenLogPath, "utf8").trim().split("\n");
    expect(tokenLog.length).toBeGreaterThan(0);
    expect(tokenLog.every((line) => {
      return line === "unset";
    })).toBe(true);
  });

  it("does not allow an inherited FLY_APP_NAME to satisfy an env file that omits it", () => {
    const dir = _createTempDir(tempDirs);
    const { FLY_APP_NAME: _omitted, ...incompleteEnv } = FLY_ENV;
    const envFile = _writeEnvFile({
      dir,
      fileName: ".env.job-server.staging",
      values: incompleteEnv,
    });
    const fakeFly = _createFakeFly({ tempDirs });

    const result = _run({
      script: DEPLOY_SCRIPT,
      args: ["staging"],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        FLY_APP_NAME: "inherited-app-should-be-cleared",
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("FLY_APP_NAME");
    expect(existsSync(fakeFly.logPath)).toBe(false);
  });

  it("stops before deploying when fly auth whoami fails", () => {
    const dir = _createTempDir(tempDirs);
    const envFile = _writeEnvFile({
      dir,
      fileName: ".env.job-server.staging",
      values: FLY_ENV,
    });
    const fakeFly = _createFakeFly({ tempDirs, authExitCode: 1 });

    const result = _run({
      script: DEPLOY_SCRIPT,
      args: ["staging"],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/\n {2}⚠️ .*fly auth login/);
    const flyCalls = readFileSync(fakeFly.logPath, "utf8");
    expect(flyCalls).toContain("auth whoami");
    expect(flyCalls).not.toContain("deploy");
  });

  it.each([
    {
      environment: "staging",
      values: {
        FLY_APP_NAME: "example-job-server-staging",
        FLY_PRIMARY_REGION: "iad",
        FLY_VM_SIZE: "shared-cpu-1x",
        FLY_VM_MEMORY: "512mb",
        JOB_SERVER_IDLE_EXIT_MS: "180000",
      },
    },
    {
      environment: "production",
      values: {
        FLY_APP_NAME: "example-job-server-prod",
        FLY_PRIMARY_REGION: "iad",
        FLY_VM_SIZE: "shared-cpu-2x",
        FLY_VM_MEMORY: "1gb",
        JOB_SERVER_IDLE_EXIT_MS: "300000",
      },
    },
  ])("deploys $environment with rendered config and expected fly flags", ({ environment, values }) => {
    const dir = _createTempDir(tempDirs);
    const envFile = _writeEnvFile({
      dir,
      fileName: `.env.job-server.${environment}`,
      values,
    });
    const fakeFly = _createFakeFly({ tempDirs });

    const result = _run({
      script: DEPLOY_SCRIPT,
      args: [environment],
      env: {
        AVA_JOB_SERVER_DEPLOY_ENV_FILE: envFile,
        PATH: `${fakeFly.fakeBin}:${process.env.PATH ?? ""}`,
        FAKE_FLY_LOG: fakeFly.logPath,
        FAKE_FLY_TOKEN_LOG: fakeFly.tokenLogPath,
        FAKE_FLY_CONFIG_COPY: fakeFly.configCopyPath,
      },
    });

    expect(result.status).toBe(0);
    const flyCalls = readFileSync(fakeFly.logPath, "utf8");
    expect(flyCalls).toContain("auth whoami");
    expect(flyCalls).toContain("deploy .");
    expect(flyCalls).toContain("--dockerfile apps/job-server/Dockerfile");
    expect(flyCalls).toContain(`--app ${values.FLY_APP_NAME}`);
    expect(flyCalls).toContain("--ha=false");
    expect(flyCalls).toMatch(/--build-arg AVA_CODE_VERSION=[0-9a-f]+/);

    const renderedConfig = readFileSync(fakeFly.configCopyPath, "utf8");
    expect(renderedConfig).toContain(`app = "${values.FLY_APP_NAME}"`);
    expect(renderedConfig).toContain(
      `primary_region = "${values.FLY_PRIMARY_REGION}"`,
    );
    expect(renderedConfig).toContain(`size = "${values.FLY_VM_SIZE}"`);
    expect(renderedConfig).toContain(`memory = "${values.FLY_VM_MEMORY}"`);
    expect(renderedConfig).toContain(
      `JOB_SERVER_IDLE_EXIT_MS = "${values.JOB_SERVER_IDLE_EXIT_MS}"`,
    );
  });
});
