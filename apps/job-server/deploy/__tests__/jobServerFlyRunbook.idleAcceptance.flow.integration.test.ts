/** Tests for Step 8a controlled idle cycle and Step 8b-8d cold-wake flows. */
import { readFileSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookIdleAcceptanceTestFixtures } from "./JobServerFlyRunbookIdleAcceptanceTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

describe("job-server-fly-runbook.md Step 8a-8d lifecycle flow", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  it.each([
    {
      label: "initially-running machine (stops first before baseline)",
      initialState: "started" as const,
      expectStopCall: true,
      emitStartingEvent: false,
    },
    {
      label: "already-stopped machine (skips stop before baseline)",
      initialState: "stopped" as const,
      expectStopCall: false,
      emitStartingEvent: false,
    },
    {
      label: "already-stopped machine emitting paired starting and started",
      initialState: "stopped" as const,
      expectStopCall: false,
      emitStartingEvent: true,
    },
  ])(
    "completes Step 8a controlled idle cycle for $label",
    ({ initialState, expectStopCall, emitStartingEvent }) => {
      const startBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
        JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8_START_QUERY,
      );
      const verifyBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
        JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8_VERIFY_QUERY,
      );
      const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
        tempDirs,
      });
      const pastStart = Date.now() - 600_000;
      const initialEvents: Array<Record<string, unknown>> = [
        { id: "old-s", type: "start", status: "started", timestamp: pastStart },
        ...(initialState === "stopped"
          ? [
              {
                id: "old-e",
                type: "exit",
                status: "stopped",
                timestamp: pastStart + 300_000,
                request: {
                  exit_event: { exit_code: 0, signal: -1, guest_signal: -1 },
                },
              },
            ]
          : []),
      ];
      const cli =
        JobServerFlyRunbookIdleAcceptanceTestFixtures.installStatefulStep8Clis({
          tempDirs,
          initialState: {
            state: initialState,
            events: initialEvents,
            logs: [],
          },
          emitStartingEvent,
        });
      const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: { FLY_APP_NAME: "example-job-server", MACHINE_ID: "mach-01" },
      });

      const startResult = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: `${startBlock.code}\nprintf 'BASELINE=%s\\n' "$CYCLE_START_UTC"`,
        env,
      });
      expect(startResult.status).toBe(0);
      const baseline = /BASELINE=([^\n]+)/.exec(startResult.stdout)?.[1] ?? "";
      expect(baseline).not.toBe("");

      const calls = readFileSync(cli.argvLog, "utf8").trim().split("\n");
      const stopIdx = calls.findIndex((line) => {
        return line.includes("fly machine stop mach-01");
      });
      const startIdx = calls.findIndex((line) => {
        return (
          line.includes("fly machine start mach-01") && line.includes("--wait")
        );
      });
      expect(startIdx).toBeGreaterThanOrEqual(0);
      if (expectStopCall) {
        expect(stopIdx).toBeGreaterThanOrEqual(0);
        expect(stopIdx).toBeLessThan(startIdx);
      } else {
        expect(stopIdx).toBe(-1);
      }

      JobServerFlyRunbookIdleAcceptanceTestFixtures.simulateCleanIdleExit(
        cli.statePath,
      );
      const verifyResult = JobServerFlyRunbookTestFixtures.runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: verifyBlock.code,
        env: { ...env, CYCLE_START_UTC: baseline },
      });
      expect(verifyResult.status).toBe(0);
    },
  );

  it("completes Step 8b-8d cold wake without prewarming /healthz or calling fly machine start", () => {
    const precheckBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
      JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8B_PRECHECK_QUERY,
    );
    const curlBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
      JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8B_CURL_QUERY,
    );
    const statusBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
      JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8C_STATUS_QUERY,
    );
    const verifyBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
      JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8_VERIFY_QUERY,
    );
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const oldStart = Date.now() - 600_000;
    const cli =
      JobServerFlyRunbookIdleAcceptanceTestFixtures.installStatefulStep8Clis({
        tempDirs,
        initialState: {
          state: "stopped",
          events: [
            {
              id: "s8a",
              type: "start",
              status: "started",
              timestamp: oldStart,
            },
            {
              id: "e8a",
              type: "exit",
              status: "stopped",
              timestamp: oldStart + 300_000,
              request: {
                exit_event: { exit_code: 0, signal: -1, guest_signal: -1 },
              },
            },
          ],
          logs: [],
        },
      });
    const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: cli.binDir,
      extra: {
        FLY_APP_NAME: "example-job-server",
        MACHINE_ID: "mach-01",
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      },
    });

    const precheck = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: `${precheckBlock.code}\nprintf 'BASELINE=%s\\n' "$CYCLE_START_UTC"`,
      env,
    });
    expect(precheck.status).toBe(0);
    const baseline = /BASELINE=([^\n]+)/.exec(precheck.stdout)?.[1] ?? "";
    expect(baseline).not.toBe("");

    const wakeRes = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: curlBlock.code,
      env: { ...env, CYCLE_START_UTC: baseline },
      stdin: "SYNTHETIC_COLD_WAKE_JWT\n",
    });
    expect(wakeRes.status).toBe(0);
    expect(wakeRes.stdout).toContain("204");

    const statusRes = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: statusBlock.code,
      env,
    });
    expect(statusRes.status).toBe(0);
    expect(statusRes.stdout).toContain("started");

    const preIdleCalls = readFileSync(cli.argvLog, "utf8");
    expect(preIdleCalls).not.toContain("fly machine start");
    expect(preIdleCalls).not.toContain("/healthz");

    JobServerFlyRunbookIdleAcceptanceTestFixtures.simulateCleanIdleExit(
      cli.statePath,
    );
    const verifyRes = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: verifyBlock.code,
      env: { ...env, CYCLE_START_UTC: baseline },
    });
    expect(verifyRes.status).toBe(0);
  });

  it("rejects Step 8b cold-wake precheck when the machine is still started", () => {
    const precheckBlock = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
      JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8B_PRECHECK_QUERY,
    );
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const cli =
      JobServerFlyRunbookIdleAcceptanceTestFixtures.installStatefulStep8Clis({
        tempDirs,
        initialState: { state: "started", events: [], logs: [] },
      });
    const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: cli.binDir,
      extra: { FLY_APP_NAME: "example-job-server", MACHINE_ID: "mach-01" },
    });

    const result = JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: precheckBlock.code,
      env,
    });

    expect(result.status).toBeGreaterThan(0);
  });
});
