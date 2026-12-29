/**
 * Behavioral tests for the job server Fly config template and render script.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { SpawnSyncReturns } from "node:child_process";

const DEPLOY_DIR = fileURLToPath(new URL(".", import.meta.url));
const RENDER_SCRIPT = join(DEPLOY_DIR, "render-fly-config.sh");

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
  ])(
    "rejects malformed $variable value $value",
    ({ variable, value }) => {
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
    },
  );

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
