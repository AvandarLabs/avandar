/**
 * Tests for Step 8a and Step 8b preflight fail-closed guards and stale
 * baseline clearing.
 */
import { readFileSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookIdleAcceptanceTestFixtures } from "./JobServerFlyRunbookIdleAcceptanceTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const STALE_BASELINE = "2026-12-29T08:00:00Z";
const STEP8_BASE_ENV = {
  FLY_APP_NAME: "example-job-server",
  MACHINE_ID: "mach-01",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  CYCLE_START_UTC: STALE_BASELINE,
};

type PreflightHarnessOptions = {
  tempDirs: string[];
  state: "started" | "stopped";
  statusRc?: number;
  stopRc?: number;
  startRc?: number;
};

type Step8aPreflightRunOptions = PreflightHarnessOptions & {
  shell: "bash" | "zsh";
};

function _createPreflightHarness(options: Readonly<PreflightHarnessOptions>): {
  cwd: string;
  env: Record<string, string>;
  argvLog: string;
} {
  const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
    tempDirs: options.tempDirs,
  });
  const cli =
    JobServerFlyRunbookIdleAcceptanceTestFixtures.installStatefulStep8Clis({
      tempDirs: options.tempDirs,
      initialState: { state: options.state, events: [], logs: [] },
      statusRc: options.statusRc,
      stopRc: options.stopRc,
      startRc: options.startRc,
    });
  const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
    tempDirs: options.tempDirs,
    binDir: cli.binDir,
    extra: STEP8_BASE_ENV,
  });
  return { cwd: fixture.rootDir, env, argvLog: cli.argvLog };
}

function _runStep8aWithBaselineProbe(
  options: Readonly<Step8aPreflightRunOptions>,
): { status: number; stdout: string; stderr: string; argvLog: string } {
  const startBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
    JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8_START_QUERY,
  );
  const harness = _createPreflightHarness(options);
  const code = [
    startBlock.code,
    "_step8a_rc=$?",
    'printf "POST_CYCLE_START=%s\\n" "${CYCLE_START_UTC-<UNSET>}"',
    'exit "$_step8a_rc"',
  ].join("\n");
  const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
    shell: options.shell,
    cwd: harness.cwd,
    code,
    env: harness.env,
  });
  return { ...result, argvLog: harness.argvLog };
}

function _runStep8bPreflightThenCurl(
  options: Readonly<{
    tempDirs: string[];
    shell: "bash" | "zsh";
    state: "started" | "stopped";
    statusRc?: number;
  }>,
): { status: number; stdout: string; stderr: string; argvLog: string } {
  const precheckBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
    JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8B_PRECHECK_QUERY,
  );
  const curlBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
    JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8B_CURL_QUERY,
  );
  const harness = _createPreflightHarness(options);
  const code = [
    precheckBlock.code,
    "_preflight_rc=$?",
    'printf "POST_CYCLE_START=%s\\n" "${CYCLE_START_UTC-<UNSET>}"',
    curlBlock.code,
    "_curl_rc=$?",
    'printf "CURL_RC=%d\\n" "$_curl_rc"',
    'exit "$_preflight_rc"',
  ].join("\n");
  const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
    shell: options.shell,
    cwd: harness.cwd,
    code,
    env: harness.env,
    stdin: "SYNTHETIC_COLD_WAKE_JWT\n",
  });
  return { ...result, argvLog: harness.argvLog };
}

describe.each(JobServerFlyRunbookTestFixtures.AVAILABLE_SHELLS)(
  "Step 8a and Step 8b preflight fail-closed guards in %s",
  (shell) => {
    const tempDirs: string[] = [];

    afterEach(() => {
      tempDirs.splice(0).forEach((dir) => {
        rmSync(dir, { recursive: true, force: true });
      });
    });

    it("exits 17, clears stale CYCLE_START_UTC, and skips stop and start when Step 8a status fails", () => {
      const result = _runStep8aWithBaselineProbe({
        tempDirs,
        shell,
        state: "stopped",
        statusRc: 17,
      });

      expect(result.status).toBe(17);
      expect(result.stdout).toContain("POST_CYCLE_START=<UNSET>");
      const calls = readFileSync(result.argvLog, "utf8");
      expect(calls).not.toContain("fly machine stop");
      expect(calls).not.toContain("fly machine start");
    });

    it("exits 7, clears stale CYCLE_START_UTC, and skips start when Step 8a stop fails", () => {
      const result = _runStep8aWithBaselineProbe({
        tempDirs,
        shell,
        state: "started",
        stopRc: 7,
      });

      expect(result.status).toBe(7);
      expect(result.stdout).toContain("POST_CYCLE_START=<UNSET>");
      const calls = readFileSync(result.argvLog, "utf8");
      expect(calls).toContain("fly machine stop");
      expect(calls).not.toContain("fly machine start");
    });

    it("exits 9 and leaves CYCLE_START_UTC unset when Step 8a start fails", () => {
      const result = _runStep8aWithBaselineProbe({
        tempDirs,
        shell,
        state: "stopped",
        startRc: 9,
      });

      expect(result.status).toBe(9);
      expect(result.stdout).toContain("POST_CYCLE_START=<UNSET>");
    });

    it("exits 17, clears stale CYCLE_START_UTC, and blocks Step 8b curl when status fails", () => {
      const result = _runStep8bPreflightThenCurl({
        tempDirs,
        shell,
        state: "stopped",
        statusRc: 17,
      });

      expect(result.status).toBe(17);
      expect(result.stdout).toContain("POST_CYCLE_START=<UNSET>");
      const curlRc = Number(/CURL_RC=(\d+)/.exec(result.stdout)?.[1] ?? "0");
      expect(curlRc).toBeGreaterThan(0);
      expect(readFileSync(result.argvLog, "utf8")).not.toContain("curl");
    });

    it("fails non-zero, clears stale CYCLE_START_UTC, and blocks Step 8b curl when machine is started", () => {
      const result = _runStep8bPreflightThenCurl({
        tempDirs,
        shell,
        state: "started",
      });

      expect(result.status).toBeGreaterThan(0);
      expect(result.stdout).toContain("POST_CYCLE_START=<UNSET>");
      const curlRc = Number(/CURL_RC=(\d+)/.exec(result.stdout)?.[1] ?? "0");
      expect(curlRc).toBeGreaterThan(0);
      expect(readFileSync(result.argvLog, "utf8")).not.toContain("curl");
    });
  },
);
