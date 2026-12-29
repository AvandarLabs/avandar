/** Behavioral tests for cycle-scoped idle acceptance and rollback guards. */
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
const CYCLE_START_UTC = "2026-12-29T08:50:00Z";
const T_0755 = 1798530900000;
const T_0800 = 1798531200000;
const T_0855 = 1798534500000;
const T_0900 = 1798534800000;
const BASE_ENV = {
  FLY_APP_NAME: "example-job-server",
  MACHINE_ID: "mach-01",
  CYCLE_START_UTC,
};

function _idleShutdownMsg(): string {
  return JSON.stringify({ level: 30, msg: "Shutting down.", reason: "idle" });
}

function _buildTwoCycleEvents(
  options: Readonly<{
    firstExitRequest: Record<string, unknown>;
    secondExitRequest: Record<string, unknown>;
  }>,
): Array<Record<string, unknown>> {
  return [
    {
      id: "evt-1",
      type: "start",
      status: "started",
      source: "flyd",
      timestamp: T_0755,
    },
    {
      id: "evt-2",
      type: "exit",
      status: "stopped",
      source: "flyd",
      timestamp: T_0800,
      request: options.firstExitRequest,
    },
    {
      id: "evt-3",
      type: "start",
      status: "started",
      source: "flyd",
      timestamp: T_0855,
    },
    {
      id: "evt-4",
      type: "exit",
      status: "stopped",
      source: "flyd",
      timestamp: T_0900,
      request: options.secondExitRequest,
    },
  ];
}

const CLEAN_EXIT_REQ = {
  exit_event: { exited_at: "2026-12-29T08:00:00Z" },
};

describe("job-server-fly-runbook.md cycle-scoped idle acceptance", () => {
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
      extraEnv?: Readonly<Record<string, string>>;
      omitCycleStart?: boolean;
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
    const base = options.omitCycleStart
      ? { FLY_APP_NAME: BASE_ENV.FLY_APP_NAME, MACHINE_ID: BASE_ENV.MACHINE_ID }
      : BASE_ENV;
    const { env } = JobServerFlyRunbookTestFixtures.createRunbookTestEnv({
      tempDirs,
      binDir: cli.binDir,
      extra: { ...base, ...options.extraEnv },
    });
    return JobServerFlyRunbookTestFixtures.runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: block.code,
      env,
    });
  };

  describe("two-cycle regression guards", () => {
    const twoCycleLogs = [
      JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
        message: _idleShutdownMsg(),
        timestamp: "2026-12-29T08:00:00.000Z",
        provider: "app",
      }),
      JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
        message: _idleShutdownMsg(),
        timestamp: "2026-12-29T08:59:59.000Z",
        provider: "app",
      }),
    ].join("\n");

    it.each([
      { label: "missing exit_event payload", secondExitRequest: {} },
      {
        label: "requested_stop true",
        secondExitRequest: { exit_event: { requested_stop: true } },
      },
      {
        label: "guest_signal 9",
        secondExitRequest: { exit_event: { guest_signal: 9 } },
      },
      {
        label: "signal 15 (SIGTERM)",
        secondExitRequest: { exit_event: { signal: 15 } },
      },
      {
        label: "guest_exit_code 1",
        secondExitRequest: { exit_event: { guest_exit_code: 1 } },
      },
      {
        label: "restarting true",
        secondExitRequest: { exit_event: { restarting: true } },
      },
      {
        label: "MonitorEvent.exit_event overriding exit_event",
        secondExitRequest: {
          exit_event: { exit_code: 0 },
          MonitorEvent: { exit_event: { exit_code: 1 } },
        },
      },
    ])(
      "fails non-zero when 09:00 exit has $label after clean 08:00 cycle",
      ({ secondExitRequest }) => {
        const statusJson = makeFlyMachineStatusJsonFromOptions({
          events: _buildTwoCycleEvents({
            firstExitRequest: CLEAN_EXIT_REQ,
            secondExitRequest,
          }),
        });

        const result = runCheck({ statusJson, logsStream: twoCycleLogs });

        expect(result.status).toBeGreaterThan(0);
      },
    );

    it("fails non-zero when 09:00 exit is clean but only stale 08:00 idle log exists", () => {
      const statusJson = makeFlyMachineStatusJsonFromOptions({
        events: _buildTwoCycleEvents({
          firstExitRequest: CLEAN_EXIT_REQ,
          secondExitRequest: {
            exit_event: { exited_at: "2026-12-29T09:00:00Z" },
          },
        }),
      });
      const staleOnlyLog =
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: _idleShutdownMsg(),
          timestamp: "2026-12-29T08:00:00.000Z",
          provider: "app",
        });

      const result = runCheck({ statusJson, logsStream: staleOnlyLog });

      expect(result.status).toBeGreaterThan(0);
    });

    it("fails closed when CYCLE_START_UTC is unset", () => {
      const statusJson = makeFlyMachineStatusJsonFromOptions({
        events: _buildTwoCycleEvents({
          firstExitRequest: CLEAN_EXIT_REQ,
          secondExitRequest: {
            exit_event: { exited_at: "2026-12-29T09:00:00Z" },
          },
        }),
      });

      const result = runCheck({
        statusJson,
        logsStream: twoCycleLogs,
        omitCycleStart: true,
      });

      expect(result.status).toBeGreaterThan(0);
    });
  });

  it("passes when an old 08:00 crash is followed by a clean 08:55-09:00 idle cycle", () => {
    const statusJson = makeFlyMachineStatusJsonFromOptions({
      events: _buildTwoCycleEvents({
        firstExitRequest: {
          restart_count: 1,
          exit_event: { exit_code: 1, oom_killed: true },
        },
        secondExitRequest: {
          exit_event: { exited_at: "2026-12-29T09:00:00Z" },
        },
      }),
    });
    const logsStream = [
      JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
        message: JSON.stringify({ level: 50, msg: "Old crash." }),
        timestamp: "2026-12-29T08:00:00.000Z",
        level: "error",
        provider: "app",
      }),
      JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
        message: _idleShutdownMsg(),
        timestamp: "2026-12-29T08:59:59.000Z",
        provider: "app",
      }),
    ].join("\n");

    const result = runCheck({ statusJson, logsStream });

    expect(result.status).toBe(0);
  });

  describe("provider distinction within the current cycle", () => {
    const cleanSecondCycleStatus = makeFlyMachineStatusJsonFromOptions({
      events: _buildTwoCycleEvents({
        firstExitRequest: CLEAN_EXIT_REQ,
        secondExitRequest: {
          exit_event: { exited_at: "2026-12-29T09:00:00Z" },
        },
      }),
    });

    it("ignores Fly Proxy error logs during startup and does not let proxy satisfy app idle shutdown", () => {
      const proxyErrWithAppIdle = [
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: "upstream connection reset during cold start",
          timestamp: "2026-12-29T08:55:01.000Z",
          level: "error",
          provider: "proxy",
        }),
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: _idleShutdownMsg(),
          timestamp: "2026-12-29T08:59:59.000Z",
          provider: "app",
        }),
      ].join("\n");
      expect(
        runCheck({
          statusJson: cleanSecondCycleStatus,
          logsStream: proxyErrWithAppIdle,
        }).status,
      ).toBe(0);

      const proxyFakeIdleOnly =
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: _idleShutdownMsg(),
          timestamp: "2026-12-29T08:59:59.000Z",
          provider: "proxy",
        });
      expect(
        runCheck({
          statusJson: cleanSecondCycleStatus,
          logsStream: proxyFakeIdleOnly,
        }).status,
      ).toBeGreaterThan(0);
    });

    it.each([
      {
        label: "app level error",
        entry:
          JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
            message: "unhandled startup failure",
            timestamp: "2026-12-29T08:56:00.000Z",
            level: "error",
            provider: "app",
          }),
      },
      {
        label: "app Pino level 50",
        entry:
          JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
            message: JSON.stringify({
              level: 50,
              msg: "Claiming a job failed.",
            }),
            timestamp: "2026-12-29T08:56:00.000Z",
            level: "info",
            provider: "app",
          }),
      },
    ])("fails non-zero on $label during the 08:55-09:00 cycle", ({ entry }) => {
      const logsStream = [
        entry,
        JobServerFlyRunbookRecoveryTestFixtures.makeFlyLogJsonFromOptions({
          message: _idleShutdownMsg(),
          timestamp: "2026-12-29T08:59:59.000Z",
          provider: "app",
        }),
      ].join("\n");

      const result = runCheck({
        statusJson: cleanSecondCycleStatus,
        logsStream,
      });

      expect(result.status).toBeGreaterThan(0);
    });
  });

  describe("incompatible rollback guard documentation", () => {
    it("never advises pausing before draining and documents the fail-closed 4-step guard for both rollback paths", () => {
      const markdown = JobServerFlyRunbookTestFixtures.readRunbookMarkdown();

      expect(markdown).not.toMatch(/pause[^.\n]*drain/i);
      expect(markdown).not.toMatch(/cordon[^.\n]*drain/i);

      const guardSections = markdown
        .split("**Incompatible-rollback guard:**")
        .slice(1)
        .map((section) => {
          return section.slice(0, 900).replace(/\s+/g, " ");
        });
      expect(guardSections.length).toBeGreaterThanOrEqual(2);
      guardSections.forEach((guard) => {
        expect(guard).toMatch(/commit.*direct-image|direct-image.*commit/i);
        expect(guard).toMatch(/disable.*producers/i);
        expect(guard).toMatch(/active compatible worker/i);
        expect(guard).toMatch(/cancel/i);
        expect(guard).toMatch(/unknown.*blocks? rollback/i);
        expect(guard).toMatch(/keep.*producers disabled.*restored.*verified/i);
      });
    });
  });
});
