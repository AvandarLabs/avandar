import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

/** Selector for matching a single fenced bash block in the Fly runbook. */
export type RunbookBlockQuery = {
  /** Heading text containing the block. */
  readonly heading: string;
  /** Numbered step prefix containing the block. */
  readonly step: string;
  /** Substring that uniquely identifies the block. */
  readonly contains: string;
};

const STEP8_START_QUERY: RunbookBlockQuery = {
  heading: "Steps per environment",
  step: "8.",
  contains: "fly machine start",
};

const STEP8_VERIFY_QUERY: RunbookBlockQuery = {
  heading: "Steps per environment",
  step: "8.",
  contains: "fly logs --app",
};

const STEP8B_PRECHECK_QUERY: RunbookBlockQuery = {
  heading: "Steps per environment",
  step: "8.",
  contains: "Expected stopped machine before cold wake",
};

const STEP8B_CURL_QUERY: RunbookBlockQuery = {
  heading: "Steps per environment",
  step: "8.",
  contains: "%{http_code} %{time_total}s",
};

const STEP8C_STATUS_QUERY: RunbookBlockQuery = {
  heading: "Steps per environment",
  step: "8.",
  contains: "fly machine list --app",
};

/** Mutable synthetic machine state shared across Step 8 mock CLIs. */
export type MachineStateFile = {
  state: "started" | "stopped";
  events: Array<Record<string, unknown>>;
  logs: string[];
};

/** Options for installing stateful Step 8 `fly` and `curl` mock CLIs. */
export type StatefulStep8CliOptions = {
  tempDirs: string[];
  initialState: Readonly<MachineStateFile>;
  emitStartingEvent?: boolean;
  statusRc?: number;
  stopRc?: number;
  startRc?: number;
};

type StatefulFlySourceOptions = {
  statePath: string;
  argvLog: string;
  emitStartingEvent: boolean;
  statusRc: number;
  stopRc: number;
  startRc: number;
};

function _buildFlyStartBranch(
  options: Readonly<{ emitStartingEvent: boolean; startRc: number }>,
): string[] {
  const pushEvents = options.emitStartingEvent
    ? [
        '  data.events.push({ id: `start-started-${now}`, type: "start", status: "started", source: "flyd", timestamp: now + 10 });',
        '  data.events.push({ id: `start-starting-${now}`, type: "start", status: "starting", source: "user", timestamp: now });',
      ]
    : [
        '  data.events.push({ id: `start-${now}`, type: "start", status: "started", source: "flyd", timestamp: now });',
      ];
  return [
    'if (args[0] === "machine" && args[1] === "start") {',
    `  if (${options.startRc} !== 0) { process.exit(${options.startRc}); }`,
    '  const now = Date.now(); data.state = "started";',
    ...pushEvents,
    "  writeFileSync(statePath, JSON.stringify(data)); process.exit(0);",
    "}",
  ];
}

function _buildStatefulFlySource(
  options: Readonly<StatefulFlySourceOptions>,
): string {
  return [
    'import { appendFileSync, readFileSync, writeFileSync } from "node:fs";',
    `const statePath = ${JSON.stringify(options.statePath)};`,
    `const argvLog = ${JSON.stringify(options.argvLog)};`,
    "const args = process.argv.slice(2);",
    'appendFileSync(argvLog, `fly ${args.join(" ")}\\n`);',
    'const data = JSON.parse(readFileSync(statePath, "utf8"));',
    'if (args[0] === "machine" && args[1] === "status") {',
    '  console.log(JSON.stringify({ id: "mach-01", state: data.state, region: "iad", cordoned: false, events: data.events }));',
    `  process.exit(${options.statusRc});`,
    "}",
    'if (args[0] === "machine" && args[1] === "list") {',
    '  console.log(JSON.stringify([{ id: "mach-01", state: data.state }])); process.exit(0);',
    "}",
    'if (args[0] === "machine" && args[1] === "stop") {',
    `  if (${options.stopRc} !== 0) { process.exit(${options.stopRc}); }`,
    '  const now = Date.now(); data.state = "stopped";',
    '  data.events.push({ id: `stop-${now}`, type: "exit", status: "stopped", timestamp: now, request: { exit_event: { exit_code: 0, guest_exit_code: 0, signal: 15, guest_signal: 15, requested_stop: true, exited_at: new Date(now).toISOString() } } });',
    "  writeFileSync(statePath, JSON.stringify(data)); process.exit(0);",
    "}",
    ..._buildFlyStartBranch({
      emitStartingEvent: options.emitStartingEvent,
      startRc: options.startRc,
    }),
    'if (args[0] === "logs") { process.stdout.write(`${data.logs.join("\\n")}\\n`); process.exit(0); }',
    "console.log(data.state); process.exit(0);",
    "",
  ].join("\n");
}

function _buildStatefulCurlSource(
  options: Readonly<{ statePath: string; argvLog: string }>,
): string {
  return [
    'import { appendFileSync, readFileSync, writeFileSync } from "node:fs";',
    `const statePath = ${JSON.stringify(options.statePath)};`,
    `const argvLog = ${JSON.stringify(options.argvLog)};`,
    "const args = process.argv.slice(2);",
    'appendFileSync(argvLog, `curl ${args.join(" ")}\\n`);',
    'if (args.join(" ").includes("/functions/v1/jobs/wake")) {',
    '  const data = JSON.parse(readFileSync(statePath, "utf8"));',
    '  const now = Date.now(); data.state = "started";',
    '  data.events.push({ id: `wake-${now}`, type: "start", status: "started", timestamp: now });',
    "  writeFileSync(statePath, JSON.stringify(data));",
    '  console.log("204 0.35s"); process.exit(0);',
    "}",
    'console.log(\'{"status":"ok"}\'); process.exit(0);',
    "",
  ].join("\n");
}

function _buildIdleCycleLogs(
  options: Readonly<{ startMs: number; exitMs: number }>,
): string[] {
  return [
    JSON.stringify({
      level: "info",
      instance: "mach-01",
      message: "🚀 Machine started",
      timestamp: new Date(options.startMs + 500).toISOString(),
      meta: { Event: { Provider: "runner" } },
    }),
    JSON.stringify({
      level: "info",
      instance: "mach-01",
      message: JSON.stringify({
        level: 30,
        msg: "Shutting down.",
        reason: "idle",
      }),
      timestamp: new Date(options.exitMs - 500).toISOString(),
      meta: { Event: { Provider: "app" } },
    }),
  ];
}

function _installStatefulStep8Clis(
  options: Readonly<StatefulStep8CliOptions>,
): { binDir: string; statePath: string; argvLog: string } {
  const dir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const binDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const statePath = join(dir, "state.json");
  const argvLog = join(dir, "argv.log");
  const flyScript = join(dir, "fake-fly.mjs");
  const curlScript = join(dir, "fake-curl.mjs");
  writeFileSync(statePath, JSON.stringify(options.initialState));
  writeFileSync(
    flyScript,
    _buildStatefulFlySource({
      statePath,
      argvLog,
      emitStartingEvent: options.emitStartingEvent ?? false,
      statusRc: options.statusRc ?? 0,
      stopRc: options.stopRc ?? 0,
      startRc: options.startRc ?? 0,
    }),
  );
  writeFileSync(curlScript, _buildStatefulCurlSource({ statePath, argvLog }));
  JobServerFlyRunbookTestFixtures.writeMockCli({
    binDir,
    name: "fly",
    scriptBody: `#!/bin/sh\nexec node "${flyScript}" "$@"\n`,
  });
  JobServerFlyRunbookTestFixtures.writeMockCli({
    binDir,
    name: "curl",
    scriptBody: `#!/bin/sh\nexec node "${curlScript}" "$@"\n`,
  });
  return { binDir, statePath, argvLog };
}

function _simulateCleanIdleExit(statePath: string): void {
  const data: MachineStateFile = JSON.parse(readFileSync(statePath, "utf8"));
  const startTimestamps = data.events.flatMap((ev) => {
    return ev.type === "start" && typeof ev.timestamp === "number"
      ? [ev.timestamp]
      : [];
  });
  const startMs =
    startTimestamps.length > 0 ? Math.max(...startTimestamps) : Date.now();
  const exitMs = startMs + 300_000;
  data.state = "stopped";
  data.events.push({
    id: `idle-${exitMs}`,
    type: "exit",
    status: "stopped",
    timestamp: exitMs,
    request: {
      exit_event: {
        exit_code: 0,
        guest_exit_code: 0,
        signal: -1,
        guest_signal: -1,
        exited_at: new Date(exitMs).toISOString(),
      },
    },
  });
  data.logs.push(..._buildIdleCycleLogs({ startMs, exitMs }));
  writeFileSync(statePath, JSON.stringify(data));
}

/**
 * Supplies the runbook selectors and fake machine transitions used by the idle
 * acceptance integration tests.
 */
export const JobServerFlyRunbookIdleAcceptanceTestFixtures = {
  /** Runbook query for the Step 8a preflight and controlled start block. */
  STEP8_START_QUERY,
  /** Runbook query for the Step 8a/8d idle acceptance verifier block. */
  STEP8_VERIFY_QUERY,
  /** Runbook query for the Step 8b stopped-machine preflight block. */
  STEP8B_PRECHECK_QUERY,
  /** Runbook query for the Step 8b cold-wake `curl` block. */
  STEP8B_CURL_QUERY,
  /** Runbook query for the Step 8c machine status check block. */
  STEP8C_STATUS_QUERY,
  /**
   * Installs stateful fake `fly` and `curl` CLIs backed by a JSON state file.
   * Used by Step 8 lifecycle and preflight integration suites.
   */
  installStatefulStep8Clis: _installStatefulStep8Clis,
  /**
   * Transitions the synthetic Step 8 machine state file from its latest start
   * event to a clean idle exit and appends matching runner and app logs.
   */
  simulateCleanIdleExit: _simulateCleanIdleExit,
};
