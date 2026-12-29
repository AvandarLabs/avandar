/**
 * Tests for collapsing Fly starting-to-started progressions in the idle
 * acceptance verifier.
 */
import { rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookIdleAcceptanceTestFixtures } from "./JobServerFlyRunbookIdleAcceptanceTestFixtures";
import { JobServerFlyRunbookRecoveryTestFixtures } from "./JobServerFlyRunbookRecoveryTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const { makeFlyMachineStatusJsonFromOptions } =
  JobServerFlyRunbookRecoveryTestFixtures;

const BASELINE_0850 = "2026-12-29T08:50:00Z";
const T_0855 = Date.parse("2026-12-29T08:55:00.000Z");
const T_0855_01 = Date.parse("2026-12-29T08:55:01.000Z");
const T_0856 = Date.parse("2026-12-29T08:56:00.000Z");
const T_0857 = Date.parse("2026-12-29T08:57:00.000Z");
const T_0858 = Date.parse("2026-12-29T08:58:00.000Z");
const T_0900 = Date.parse("2026-12-29T09:00:00.000Z");

const CLEAN_WIRE_EXIT = {
  exit_event: {
    exit_code: 0,
    guest_exit_code: 0,
    signal: -1,
    guest_signal: -1,
    exited_at: "2026-12-29T09:00:00Z",
  },
};

const CLEAN_0859_LOG =
  JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
    message: JSON.stringify({
      level: 30,
      msg: "Shutting down.",
      reason: "idle",
    }),
    timestamp: "2026-12-29T08:59:59.000Z",
    provider: "app",
  });

function _startEv(
  options: Readonly<{
    id: string;
    status: string;
    timestamp: number;
    source?: string;
  }>,
): Record<string, unknown> {
  return {
    id: options.id,
    type: "start",
    status: options.status,
    source: options.source ?? (options.status === "starting" ? "user" : "flyd"),
    timestamp: options.timestamp,
  };
}

function _exitEv(
  options: Readonly<{
    id: string;
    timestamp: number;
    request?: Readonly<Record<string, unknown>>;
  }>,
): Record<string, unknown> {
  return {
    id: options.id,
    type: "exit",
    status: "stopped",
    source: "flyd",
    timestamp: options.timestamp,
    request: options.request ?? CLEAN_WIRE_EXIT,
  };
}

describe("job-server-fly-runbook.md idle verifier starting-to-started progressions", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => {
      rmSync(dir, { recursive: true, force: true });
    });
  });

  const runCheck = (
    options: Readonly<{
      events: ReadonlyArray<Record<string, unknown>>;
      logsStream?: string;
    }>,
  ) => {
    const block = JobServerFlyRunbookTestFixtures.findRunbookBashBlock(
      JobServerFlyRunbookIdleAcceptanceTestFixtures.STEP8_VERIFY_QUERY,
    );
    const fixture = DeployScriptsTestFixtures.createDeployCheckoutFixture({
      tempDirs,
    });
    const cli = JobServerFlyRunbookRecoveryTestFixtures.installAcceptanceClis({
      tempDirs,
      machineStatusJson: makeFlyMachineStatusJsonFromOptions({
        events: options.events,
      }),
      logsStream: `${options.logsStream ?? CLEAN_0859_LOG}\n`,
    });
    const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: cli.binDir,
      extra: {
        FLY_APP_NAME: "example-job-server",
        MACHINE_ID: "mach-01",
        CYCLE_START_UTC: BASELINE_0850,
      },
    });
    return JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: block.code,
      env,
    });
  };

  describe("valid Fly starting-to-started pairs", () => {
    it("passes on newest-first Fly wire order with distinct timestamps and clean exit", () => {
      const result = runCheck({
        events: [
          _exitEv({ id: "evt-exit", timestamp: T_0900 }),
          _startEv({
            id: "evt-started",
            status: "started",
            source: "flyd",
            timestamp: T_0855_01,
          }),
          _startEv({
            id: "evt-starting",
            status: "starting",
            source: "user",
            timestamp: T_0855,
          }),
        ],
      });

      expect(result.status).toBe(0);
    });

    it("passes on same-millisecond newest-first starting and started pair", () => {
      const result = runCheck({
        events: [
          _exitEv({ id: "evt-exit", timestamp: T_0900 }),
          _startEv({
            id: "evt-started",
            status: "started",
            source: "flyd",
            timestamp: T_0855,
          }),
          _startEv({
            id: "evt-starting",
            status: "starting",
            source: "user",
            timestamp: T_0855,
          }),
        ],
      });

      expect(result.status).toBe(0);
    });
  });

  describe("invalid start progressions and duplicate cycles", () => {
    it.each([
      {
        label: "two paired start attempts across two exits",
        expectedStderr: "Expected 1 start attempt and 1 exit",
        events: [
          _startEv({ id: "s1a", status: "starting", timestamp: T_0855 }),
          _startEv({ id: "s1b", status: "started", timestamp: T_0855_01 }),
          _exitEv({ id: "e1", timestamp: T_0856 }),
          _startEv({ id: "s2a", status: "starting", timestamp: T_0857 }),
          _startEv({ id: "s2b", status: "started", timestamp: T_0858 }),
          _exitEv({ id: "e2", timestamp: T_0900 }),
        ],
      },
      {
        label: "two paired start attempts before a single exit",
        expectedStderr: "Expected 1 start attempt and 1 exit",
        events: [
          _startEv({ id: "s1a", status: "starting", timestamp: T_0855 }),
          _startEv({ id: "s1b", status: "started", timestamp: T_0855_01 }),
          _startEv({ id: "s2a", status: "starting", timestamp: T_0856 }),
          _startEv({ id: "s2b", status: "started", timestamp: T_0857 }),
          _exitEv({ id: "e1", timestamp: T_0900 }),
        ],
      },
      {
        label: "two started events before exit",
        expectedStderr: "Expected 1 start attempt and 1 exit",
        events: [
          _startEv({ id: "s1", status: "started", timestamp: T_0855 }),
          _startEv({ id: "s2", status: "started", timestamp: T_0856 }),
          _exitEv({ id: "e1", timestamp: T_0900 }),
        ],
      },
      {
        label: "two starting events before started",
        expectedStderr: "Duplicate starting event before started",
        events: [
          _startEv({ id: "s1", status: "starting", timestamp: T_0855 }),
          _startEv({ id: "s2", status: "starting", timestamp: T_0855_01 }),
          _startEv({ id: "s3", status: "started", timestamp: T_0856 }),
          _exitEv({ id: "e1", timestamp: T_0900 }),
        ],
      },
      {
        label: "lone starting without started before exit",
        expectedStderr: "Machine exited before start reached started state",
        events: [
          _startEv({ id: "s1", status: "starting", timestamp: T_0855 }),
          _exitEv({ id: "e1", timestamp: T_0900 }),
        ],
      },
      {
        label: "out-of-order started followed by starting before exit",
        expectedStderr: "Machine exited before start reached started state",
        events: [
          _startEv({ id: "s1", status: "started", timestamp: T_0855 }),
          _startEv({ id: "s2", status: "starting", timestamp: T_0856 }),
          _exitEv({ id: "e1", timestamp: T_0900 }),
        ],
      },
      {
        label: "intervening exit between starting and started",
        expectedStderr: "Machine exited before start reached started state",
        events: [
          _startEv({ id: "s1", status: "starting", timestamp: T_0855 }),
          _exitEv({ id: "e1", timestamp: T_0856 }),
          _startEv({ id: "s2", status: "started", timestamp: T_0857 }),
        ],
      },
      {
        label: "unexpected start status created",
        expectedStderr: "Unexpected start event status: created",
        events: [
          _startEv({ id: "s1", status: "created", timestamp: T_0855 }),
          _exitEv({ id: "e1", timestamp: T_0900 }),
        ],
      },
      {
        label: "lone start event sharing a non-empty id with exit",
        expectedStderr: "cannot share an event id",
        events: [
          _startEv({ id: "dup-id", status: "started", timestamp: T_0855 }),
          _exitEv({ id: "dup-id", timestamp: T_0900 }),
        ],
      },
      {
        label: "paired starting event sharing a non-empty id with exit",
        expectedStderr: "cannot share an event id",
        events: [
          _startEv({ id: "dup-id", status: "starting", timestamp: T_0855 }),
          _startEv({ id: "evt-ok", status: "started", timestamp: T_0855_01 }),
          _exitEv({ id: "dup-id", timestamp: T_0900 }),
        ],
      },
    ])("fails non-zero on $label", ({ events, expectedStderr }) => {
      const result = runCheck({ events });

      expect(result.status).toBeGreaterThan(0);
      expect(result.stderr).toContain(expectedStderr);
    });
  });

  describe("paired starting-to-started with unclean events or boot errors", () => {
    const pairedStarts = [
      _startEv({ id: "evt-starting", status: "starting", timestamp: T_0855 }),
      _startEv({ id: "evt-started", status: "started", timestamp: T_0855_01 }),
    ];

    it.each([
      {
        label: "a restart lifecycle event",
        expectedStderr: "Unexpected machine restart event",
        events: [
          ...pairedStarts,
          {
            id: "evt-restart",
            type: "restart",
            status: "started",
            timestamp: T_0856,
          },
          _exitEv({ id: "evt-exit", timestamp: T_0900 }),
        ],
      },
      {
        label: "restart_count 1 on exit",
        expectedStderr: "Unexpected restart_count",
        events: [
          ...pairedStarts,
          _exitEv({
            id: "evt-exit",
            timestamp: T_0900,
            request: { ...CLEAN_WIRE_EXIT, restart_count: 1 },
          }),
        ],
      },
      {
        label: "abnormal exit_code 1",
        expectedStderr: "Unclean machine exit",
        events: [
          ...pairedStarts,
          _exitEv({
            id: "evt-exit",
            timestamp: T_0900,
            request: { exit_event: { exit_code: 1 } },
          }),
        ],
      },
      {
        label: "abnormal signal 15",
        expectedStderr: "Unclean machine exit",
        events: [
          ...pairedStarts,
          _exitEv({
            id: "evt-exit",
            timestamp: T_0900,
            request: { exit_event: { signal: 15 } },
          }),
        ],
      },
      {
        label: "requested_stop true",
        expectedStderr: "Unclean machine exit",
        events: [
          ...pairedStarts,
          _exitEv({
            id: "evt-exit",
            timestamp: T_0900,
            request: { exit_event: { requested_stop: true } },
          }),
        ],
      },
    ])(
      "fails non-zero when paired start hits $label",
      ({ events, expectedStderr }) => {
        const result = runCheck({ events });

        expect(result.status).toBeGreaterThan(0);
        expect(result.stderr).toContain(expectedStderr);
      },
    );

    it("fails non-zero on a pre-exit app error logged between starting and started", () => {
      const logsStream = [
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: JSON.stringify({ level: 50, msg: "Early boot error." }),
          timestamp: "2026-12-29T08:55:00.500Z",
          provider: "app",
        }),
        CLEAN_0859_LOG,
      ].join("\n");

      const result = runCheck({
        events: [
          _exitEv({ id: "evt-exit", timestamp: T_0900 }),
          _startEv({
            id: "evt-started",
            status: "started",
            timestamp: T_0855_01,
          }),
          _startEv({
            id: "evt-starting",
            status: "starting",
            timestamp: T_0855,
          }),
        ],
        logsStream,
      });

      expect(result.status).toBeGreaterThan(0);
      expect(result.stderr).toContain("Early boot error.");
    });
  });
});
