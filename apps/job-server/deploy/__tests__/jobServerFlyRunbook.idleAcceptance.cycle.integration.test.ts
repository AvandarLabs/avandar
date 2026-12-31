/**
 * Tests for Fly idle sentinels, astral log parsing, and post-baseline
 * cycles.
 */
import { rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const { makeFlyMachineStatusJsonFromOptions } =
  JobServerFlyRunbookRecoveryTestFixtures;

const ACCEPT_QUERY = {
  heading: "Steps per environment",
  step: "8.",
  contains: "fly logs --app",
};
const BASELINE_0850 = "2026-12-29T08:50:00Z";
const BASELINE_0856 = "2026-12-29T08:56:00Z";
const T_0840 = Date.parse("2026-12-29T08:40:00Z");
const T_0845 = Date.parse("2026-12-29T08:45:00Z");
const T_0850_01 = Date.parse("2026-12-29T08:50:01Z");
const T_0850_06 = Date.parse("2026-12-29T08:50:06Z");
const T_0855 = Date.parse("2026-12-29T08:55:00Z");
const T_0900 = Date.parse("2026-12-29T09:00:00Z");

const CLEAN_WIRE_EXIT = {
  exit_event: {
    exit_code: 0,
    guest_exit_code: 0,
    signal: -1,
    guest_signal: -1,
    exited_at: "2026-12-29T09:00:00Z",
  },
};
const CLEAN_OMITTED_EXIT = {
  exit_event: { exited_at: "2026-12-29T09:00:00Z" },
};

function _idleLogMessage(
  extra: Readonly<Record<string, unknown>> = {},
): string {
  return JSON.stringify({
    level: 30,
    msg: "Shutting down.",
    reason: "idle",
    ...extra,
  });
}

function _buildSingleCycleStatus(
  exitRequest: Readonly<Record<string, unknown>>,
): string {
  return makeFlyMachineStatusJsonFromOptions({
    events: [
      {
        id: "evt-start",
        type: "start",
        status: "started",
        source: "flyd",
        timestamp: T_0855,
      },
      {
        id: "evt-exit",
        type: "exit",
        status: "stopped",
        source: "flyd",
        timestamp: T_0900,
        request: exitRequest,
      },
    ],
  });
}

const CLEAN_0859_LOG =
  JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
    message: _idleLogMessage(),
    timestamp: "2026-12-29T08:59:59.000Z",
    provider: "app",
  });

describe("job-server-fly-runbook.md idle verifier sentinels, astral logs, and cycle isolation", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  const runCheck = (
    options: Readonly<{
      statusJson: string;
      logsStream: string;
      cycleStartUtc?: string;
    }>,
  ) => {
    const block =
      JobServerFlyRunbookTestFixtures.findRunbookBashBlock(ACCEPT_QUERY);
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const cli = JobServerFlyRunbookRecoveryTestFixtures.installAcceptanceClis({
      tempDirs,
      machineStatusJson: options.statusJson,
      logsStream: `${options.logsStream}\n`,
    });
    const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: cli.binDir,
      extra: {
        FLY_APP_NAME: "example-job-server",
        MACHINE_ID: "mach-01",
        CYCLE_START_UTC: options.cycleStartUtc ?? BASELINE_0850,
      },
    });
    return JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: block.code,
      env,
    });
  };

  describe("Fly no-signal sentinel normalization", () => {
    it("passes on real Fly wire clean exit with signal -1 and guest_signal -1", () => {
      const result = runCheck({
        statusJson: _buildSingleCycleStatus(CLEAN_WIRE_EXIT),
        logsStream: CLEAN_0859_LOG,
      });

      expect(result.status).toBe(0);
    });

    it.each([
      {
        label: "omitted signal fields on direct exit_event",
        directExit: { exit_code: 0, guest_exit_code: 0 },
      },
      {
        label: "zero signal fields on direct exit_event",
        directExit: {
          exit_code: 0,
          guest_exit_code: 0,
          signal: 0,
          guest_signal: 0,
        },
      },
    ])(
      "passes when MonitorEvent.exit_event uses -1 sentinels and $label",
      ({ directExit }) => {
        const statusJson = _buildSingleCycleStatus({
          MonitorEvent: {
            exit_event: {
              exit_code: 0,
              guest_exit_code: 0,
              signal: -1,
              guest_signal: -1,
            },
          },
          exit_event: directExit,
        });

        const result = runCheck({ statusJson, logsStream: CLEAN_0859_LOG });

        expect(result.status).toBe(0);
      },
    );

    it.each([
      { label: "signal 15", exitEvent: { signal: 15 } },
      { label: "guest_signal 9", exitEvent: { guest_signal: 9 } },
      { label: "malformed signal -2", exitEvent: { signal: -2 } },
      { label: "non-integer signal 1.5", exitEvent: { signal: 1.5 } },
      { label: "string signal", exitEvent: { signal: "0" } },
      { label: "null signal", exitEvent: { signal: null } },
      { label: "requested_stop true", exitEvent: { requested_stop: true } },
      { label: "oom_killed true", exitEvent: { oom_killed: true } },
      { label: "exit_code 1", exitEvent: { exit_code: 1 } },
      { label: "string exit_code", exitEvent: { exit_code: "0" } },
      { label: "non-boolean oom_killed", exitEvent: { oom_killed: "false" } },
    ])("fails non-zero on $label", ({ exitEvent }) => {
      const statusJson = _buildSingleCycleStatus({ exit_event: exitEvent });

      const result = runCheck({ statusJson, logsStream: CLEAN_0859_LOG });

      expect(result.status).toBeGreaterThan(0);
    });
  });

  describe("strict single post-baseline cycle and error scanning", () => {
    it("fails non-zero on a post-baseline crash followed by a clean restart cycle", () => {
      const statusJson = makeFlyMachineStatusJsonFromOptions({
        events: [
          {
            id: "s1",
            type: "start",
            status: "started",
            timestamp: T_0850_01,
          },
          {
            id: "e1",
            type: "exit",
            status: "stopped",
            timestamp: T_0850_06,
            request: {
              restart_count: 1,
              exit_event: { exit_code: 1, restarting: true },
            },
          },
          { id: "s2", type: "start", status: "started", timestamp: T_0855 },
          {
            id: "e2",
            type: "exit",
            status: "stopped",
            timestamp: T_0900,
            request: CLEAN_OMITTED_EXIT,
          },
        ],
      });
      const logsStream = [
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: JSON.stringify({ level: 50, msg: "Claiming a job failed." }),
          timestamp: "2026-12-29T08:50:05.000Z",
          provider: "app",
        }),
        CLEAN_0859_LOG,
      ].join("\n");

      const result = runCheck({ statusJson, logsStream });

      expect(result.status).toBeGreaterThan(0);
    });

    it("fails non-zero on a post-baseline app error between sinceMs and cycleStartMs - 1000", () => {
      const logsStream = [
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: JSON.stringify({
            level: 50,
            msg: "Early post-baseline error.",
          }),
          timestamp: "2026-12-29T08:51:00.000Z",
          provider: "app",
        }),
        CLEAN_0859_LOG,
      ].join("\n");

      const result = runCheck({
        statusJson: _buildSingleCycleStatus(CLEAN_OMITTED_EXIT),
        logsStream,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(result.stderr).toContain("Early post-baseline error.");
    });

    it("passes on a pre-baseline crash followed by one clean post-baseline cycle and proxy chatter", () => {
      const statusJson = makeFlyMachineStatusJsonFromOptions({
        events: [
          {
            id: "old-s",
            type: "start",
            status: "started",
            timestamp: T_0840,
          },
          {
            id: "old-e",
            type: "exit",
            status: "stopped",
            timestamp: T_0845,
            request: {
              restart_count: 1,
              exit_event: { exit_code: 1, oom_killed: true },
            },
          },
          {
            id: "new-s",
            type: "start",
            status: "started",
            timestamp: T_0855,
          },
          {
            id: "new-e",
            type: "exit",
            status: "stopped",
            timestamp: T_0900,
            request: CLEAN_WIRE_EXIT,
          },
        ],
      });
      const logsStream = [
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: JSON.stringify({ level: 50, msg: "Pre-baseline crash." }),
          timestamp: "2026-12-29T08:44:00.000Z",
          level: "error",
          provider: "app",
        }),
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: "upstream reset during cold boot",
          timestamp: "2026-12-29T08:55:01.000Z",
          level: "error",
          provider: "proxy",
        }),
        CLEAN_0859_LOG,
      ].join("\n");

      const result = runCheck({ statusJson, logsStream });

      expect(result.status).toBe(0);
    });

    it("fails non-zero when start occurred before --since and only exit is post-baseline", () => {
      const result = runCheck({
        statusJson: _buildSingleCycleStatus(CLEAN_OMITTED_EXIT),
        logsStream: CLEAN_0859_LOG,
        cycleStartUtc: BASELINE_0856,
      });

      expect(result.status).toBeGreaterThan(0);
    });
  });

  describe("astral Unicode JSON log stream parsing", () => {
    it("parses runner and app logs containing astral Unicode emojis cleanly", () => {
      const logsStream = [
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: "🚀 Machine starting in iad",
          timestamp: "2026-12-29T08:55:01.000Z",
          provider: "runner",
        }),
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: _idleLogMessage({ note: "🧪 clean idle" }),
          timestamp: "2026-12-29T08:59:59.000Z",
          provider: "app",
        }),
      ].join("\n");

      const result = runCheck({
        statusJson: _buildSingleCycleStatus(CLEAN_WIRE_EXIT),
        logsStream,
      });

      expect(result.status).toBe(0);
    });

    it("fails on truncated JSON after astral Unicode", () => {
      const logsStream = [
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: "🚀 Machine starting",
          timestamp: "2026-12-29T08:55:01.000Z",
          provider: "runner",
        }),
        CLEAN_0859_LOG,
        '{"timestamp":"2026-12-29T08:59:59.500Z","message":"truncated',
      ].join("\n");

      const result = runCheck({
        statusJson: _buildSingleCycleStatus(CLEAN_OMITTED_EXIT),
        logsStream,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(result.stderr).toContain("Incomplete JSON");
    });

    it("fails on an app level 50 error appearing after astral Unicode logs", () => {
      const logsStream = [
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: "🚀 Machine starting",
          timestamp: "2026-12-29T08:55:01.000Z",
          provider: "runner",
        }),
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: JSON.stringify({
            level: 50,
            msg: "🧪 Claiming a job failed.",
          }),
          timestamp: "2026-12-29T08:56:00.000Z",
          provider: "app",
        }),
        CLEAN_0859_LOG,
      ].join("\n");

      const result = runCheck({
        statusJson: _buildSingleCycleStatus(CLEAN_OMITTED_EXIT),
        logsStream,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(result.stderr).toContain("Claiming a job failed.");
    });
  });
});
