/** Behavioral tests for the job server Fly config template and renderer. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";

describe("render-fly-config.sh", () => {
  it("fills every placeholder from the environment with expected Fly settings", () => {
    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.RENDER_SCRIPT,
      args: [],
      env: DeployScriptsTestFixtures.FLY_ENV,
    });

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

  it("renders health check timing within the 10-second wake budget", () => {
    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.RENDER_SCRIPT,
      args: [],
      env: DeployScriptsTestFixtures.FLY_ENV,
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('grace_period = "3s"');
    expect(result.stdout).toContain('interval = "5s"');
    expect(result.stdout).toContain('timeout = "2s"');
    expect(result.stdout).toContain('method = "GET"');
    expect(result.stdout).toContain('path = "/healthz"');
  });

  it("fails naming the missing variable when one variable is unset", () => {
    const { FLY_APP_NAME: _omitted, ...env } =
      DeployScriptsTestFixtures.FLY_ENV;

    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.RENDER_SCRIPT,
      args: [],
      env,
    });

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("❌");
    expect(result.stderr).toContain("FLY_APP_NAME");
    expect(result.stderr).toMatch(/\n {2}⚠️ /);
  });

  it("fails naming all missing or whitespace-only variables", () => {
    const { FLY_APP_NAME: _omitted, ...rest } =
      DeployScriptsTestFixtures.FLY_ENV;
    const env = {
      ...rest,
      FLY_PRIMARY_REGION: "   ",
      JOB_SERVER_IDLE_EXIT_MS: "\t ",
    };

    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.RENDER_SCRIPT,
      args: [],
      env,
    });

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
    { variable: "FLY_APP_NAME", value: "-leading-hyphen" },
    { variable: "FLY_APP_NAME", value: "trailing-hyphen-" },
    { variable: "FLY_APP_NAME", value: "a".repeat(64) },
    { variable: "FLY_PRIMARY_REGION", value: "IAD" },
    { variable: "FLY_PRIMARY_REGION", value: "us-east" },
    { variable: "FLY_PRIMARY_REGION", value: "ia" },
    { variable: "FLY_PRIMARY_REGION", value: "iad1" },
    { variable: "FLY_PRIMARY_REGION", value: "iad\nord" },
    { variable: "FLY_VM_SIZE", value: "shared cpu 1x" },
    { variable: "FLY_VM_SIZE", value: "Shared-CPU-1x" },
    { variable: "FLY_VM_SIZE", value: 'shared"1x' },
    { variable: "FLY_VM_SIZE", value: "512mb" },
    { variable: "FLY_VM_SIZE", value: "shared-cpu-0x" },
    { variable: "FLY_VM_SIZE", value: "performance-0x" },
    { variable: "FLY_VM_SIZE", value: "shared-cpu-01x" },
    { variable: "FLY_VM_SIZE", value: "dedicated-cpu-1x" },
    { variable: "FLY_VM_MEMORY", value: "512" },
    { variable: "FLY_VM_MEMORY", value: "0mb" },
    { variable: "FLY_VM_MEMORY", value: "512tb" },
    { variable: "FLY_VM_MEMORY", value: "512MB" },
    { variable: "FLY_VM_MEMORY", value: " 512mb" },
  ])("rejects malformed $variable value $value", ({ variable, value }) => {
    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.RENDER_SCRIPT,
      args: [],
      env: { ...DeployScriptsTestFixtures.FLY_ENV, [variable]: value },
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
  ])(
    "rejects out-of-bounds or malformed JOB_SERVER_IDLE_EXIT_MS %s",
    (value) => {
      const result = DeployScriptsTestFixtures.runDeployScript({
        script: DeployScriptsTestFixtures.RENDER_SCRIPT,
        args: [],
        env: {
          ...DeployScriptsTestFixtures.FLY_ENV,
          JOB_SERVER_IDLE_EXIT_MS: value,
        },
      });

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("❌");
      expect(result.stderr).toContain("JOB_SERVER_IDLE_EXIT_MS");
      expect(result.stderr).toMatch(/\n {2}⚠️ /);
    },
  );

  it.each(["1", "300000", "2147483647"])(
    "accepts valid JOB_SERVER_IDLE_EXIT_MS %s",
    (value) => {
      const result = DeployScriptsTestFixtures.runDeployScript({
        script: DeployScriptsTestFixtures.RENDER_SCRIPT,
        args: [],
        env: {
          ...DeployScriptsTestFixtures.FLY_ENV,
          JOB_SERVER_IDLE_EXIT_MS: value,
        },
      });

      expect(result.status).toBe(0);
      expect(result.stdout).toContain(`JOB_SERVER_IDLE_EXIT_MS = "${value}"`);
    },
  );

  it.each(["a", "a1", "example-job-server-1", "a".repeat(63)])(
    "writes valid FLY_APP_NAME %s to the rendered config",
    (value) => {
      const result = DeployScriptsTestFixtures.runDeployScript({
        script: DeployScriptsTestFixtures.RENDER_SCRIPT,
        args: [],
        env: { ...DeployScriptsTestFixtures.FLY_ENV, FLY_APP_NAME: value },
      });

      expect(result.status).toBe(0);
      expect(result.stdout).toContain(`app = "${value}"`);
    },
  );

  it.each([
    "shared-cpu-1x",
    "shared-cpu-2x",
    "shared-cpu-4x",
    "shared-cpu-6x",
    "shared-cpu-8x",
    "performance-1x",
    "performance-2x",
    "performance-4x",
    "performance-6x",
    "performance-8x",
    "performance-10x",
    "performance-12x",
    "performance-14x",
    "performance-16x",
  ])(
    "writes documented FLY_VM_SIZE preset %s to the rendered config",
    (value) => {
      const result = DeployScriptsTestFixtures.runDeployScript({
        script: DeployScriptsTestFixtures.RENDER_SCRIPT,
        args: [],
        env: { ...DeployScriptsTestFixtures.FLY_ENV, FLY_VM_SIZE: value },
      });

      expect(result.status).toBe(0);
      expect(result.stdout).toContain(`size = "${value}"`);
    },
  );

  it.each([["-h"], ["--help"]])(
    "prints help for %s without reading the environment",
    (flag) => {
      const result = DeployScriptsTestFixtures.runDeployScript({
        script: DeployScriptsTestFixtures.RENDER_SCRIPT,
        args: [flag],
        env: {},
      });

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
    const result = DeployScriptsTestFixtures.runDeployScript({
      script: DeployScriptsTestFixtures.RENDER_SCRIPT,
      args,
      env: DeployScriptsTestFixtures.FLY_ENV,
    });

    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(/Usage:/);
  });

  it("omits Avandar from the template regardless of case", () => {
    const template = readFileSync(
      join(DeployScriptsTestFixtures.DEPLOY_DIR, "fly.toml.template"),
      "utf8",
    );

    expect(template).not.toMatch(/avandar/i);
  });
});
