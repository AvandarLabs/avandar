/** Tests for Step 8a controlled idle cycle and Step 8b-8d cold-wake flows. */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createDeployCheckoutFixture,
  createTempDir,
} from "./deployScripts.fixtures";
import {
  createRunbookTestEnv,
  findRunbookBashBlock,
  runShellSnippet,
  writeMockCli,
} from "./jobServerFlyRunbook.fixtures";

const STEP8_START_QUERY = {
  heading: "Steps per environment",
  step: "8.",
  contains: "fly machine start",
};
const STEP8_VERIFY_QUERY = {
  heading: "Steps per environment",
  step: "8.",
  contains: "fly logs --app",
};
const STEP8B_PRECHECK_QUERY = {
  heading: "Steps per environment",
  step: "8.",
  contains: "Expected stopped machine before cold wake",
};
const STEP8B_CURL_QUERY = {
  heading: "Steps per environment",
  step: "8.",
  contains: "%{http_code} %{time_total}s",
};
const STEP8C_STATUS_QUERY = {
  heading: "Steps per environment",
  step: "8.",
  contains: "fly machine list --app",
};

type MachineStateFile = {
  state: "started" | "stopped";
  events: Array<Record<string, unknown>>;
  logs: string[];
};

function _buildStatefulFlySource(
  options: Readonly<{ statePath: string; argvLog: string }>,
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
    "  process.exit(0);",
    "}",
    'if (args[0] === "machine" && args[1] === "list") {',
    '  console.log(JSON.stringify([{ id: "mach-01", state: data.state }])); process.exit(0);',
    "}",
    'if (args[0] === "machine" && args[1] === "stop") {',
    '  const now = Date.now(); data.state = "stopped";',
    '  data.events.push({ id: `stop-${now}`, type: "exit", status: "stopped", timestamp: now, request: { exit_event: { exit_code: 0, guest_exit_code: 0, signal: 15, guest_signal: 15, requested_stop: true, exited_at: new Date(now).toISOString() } } });',
    "  writeFileSync(statePath, JSON.stringify(data)); process.exit(0);",
    "}",
    'if (args[0] === "machine" && args[1] === "start") {',
    '  const now = Date.now(); data.state = "started";',
    '  data.events.push({ id: `start-${now}`, type: "start", status: "started", timestamp: now });',
    "  writeFileSync(statePath, JSON.stringify(data)); process.exit(0);",
    "}",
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

function _installStatefulStep8Clis(
  options: Readonly<{
    tempDirs: string[];
    initialState: Readonly<MachineStateFile>;
  }>,
): { binDir: string; statePath: string; argvLog: string } {
  const dir = createTempDir(options.tempDirs);
  const binDir = createTempDir(options.tempDirs);
  const statePath = join(dir, "state.json");
  const argvLog = join(dir, "argv.log");
  const flyScript = join(dir, "fake-fly.mjs");
  const curlScript = join(dir, "fake-curl.mjs");
  writeFileSync(statePath, JSON.stringify(options.initialState));
  writeFileSync(flyScript, _buildStatefulFlySource({ statePath, argvLog }));
  writeFileSync(curlScript, _buildStatefulCurlSource({ statePath, argvLog }));
  writeMockCli({
    binDir,
    name: "fly",
    scriptBody: `#!/bin/sh\nexec node "${flyScript}" "$@"\n`,
  });
  writeMockCli({
    binDir,
    name: "curl",
    scriptBody: `#!/bin/sh\nexec node "${curlScript}" "$@"\n`,
  });
  return { binDir, statePath, argvLog };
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

function _simulateCleanIdleExit(statePath: string): void {
  const data = JSON.parse(readFileSync(statePath, "utf8")) as MachineStateFile;
  const lastStart = data.events.findLast((ev) => {
    return ev.type === "start";
  });
  const startMs =
    typeof lastStart?.timestamp === "number" ? lastStart.timestamp : Date.now();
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
    },
    {
      label: "already-stopped machine (skips stop before baseline)",
      initialState: "stopped" as const,
      expectStopCall: false,
    },
  ])(
    "completes Step 8a controlled idle cycle for $label",
    ({ initialState, expectStopCall }) => {
      const startBlock = findRunbookBashBlock(STEP8_START_QUERY);
      const verifyBlock = findRunbookBashBlock(STEP8_VERIFY_QUERY);
      const fixture = createDeployCheckoutFixture({ tempDirs });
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
      const cli = _installStatefulStep8Clis({
        tempDirs,
        initialState: { state: initialState, events: initialEvents, logs: [] },
      });
      const { env } = createRunbookTestEnv({
        tempDirs,
        binDir: cli.binDir,
        extra: { FLY_APP_NAME: "example-job-server", MACHINE_ID: "mach-01" },
      });

      const startResult = runShellSnippet({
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

      _simulateCleanIdleExit(cli.statePath);
      const verifyResult = runShellSnippet({
        shell: "bash",
        cwd: fixture.rootDir,
        code: verifyBlock.code,
        env: { ...env, CYCLE_START_UTC: baseline },
      });
      expect(verifyResult.status).toBe(0);
    },
  );

  it("completes Step 8b-8d cold wake without prewarming /healthz or calling fly machine start", () => {
    const precheckBlock = findRunbookBashBlock(STEP8B_PRECHECK_QUERY);
    const curlBlock = findRunbookBashBlock(STEP8B_CURL_QUERY);
    const statusBlock = findRunbookBashBlock(STEP8C_STATUS_QUERY);
    const verifyBlock = findRunbookBashBlock(STEP8_VERIFY_QUERY);
    const fixture = createDeployCheckoutFixture({ tempDirs });
    const oldStart = Date.now() - 600_000;
    const cli = _installStatefulStep8Clis({
      tempDirs,
      initialState: {
        state: "stopped",
        events: [
          { id: "s8a", type: "start", status: "started", timestamp: oldStart },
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
    const { env } = createRunbookTestEnv({
      tempDirs,
      binDir: cli.binDir,
      extra: {
        FLY_APP_NAME: "example-job-server",
        MACHINE_ID: "mach-01",
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      },
    });

    const precheck = runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: `${precheckBlock.code}\nprintf 'BASELINE=%s\\n' "$CYCLE_START_UTC"`,
      env,
    });
    expect(precheck.status).toBe(0);
    const baseline = /BASELINE=([^\n]+)/.exec(precheck.stdout)?.[1] ?? "";
    expect(baseline).not.toBe("");

    const wakeRes = runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: curlBlock.code,
      env,
      stdin: "SYNTHETIC_COLD_WAKE_JWT\n",
    });
    expect(wakeRes.status).toBe(0);
    expect(wakeRes.stdout).toContain("204");

    const statusRes = runShellSnippet({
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

    _simulateCleanIdleExit(cli.statePath);
    const verifyRes = runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: verifyBlock.code,
      env: { ...env, CYCLE_START_UTC: baseline },
    });
    expect(verifyRes.status).toBe(0);
  });

  it("rejects Step 8b cold-wake precheck when the machine is still started", () => {
    const precheckBlock = findRunbookBashBlock(STEP8B_PRECHECK_QUERY);
    const fixture = createDeployCheckoutFixture({ tempDirs });
    const cli = _installStatefulStep8Clis({
      tempDirs,
      initialState: { state: "started", events: [], logs: [] },
    });
    const { env } = createRunbookTestEnv({
      tempDirs,
      binDir: cli.binDir,
      extra: { FLY_APP_NAME: "example-job-server", MACHINE_ID: "mach-01" },
    });

    const result = runShellSnippet({
      shell: "bash",
      cwd: fixture.rootDir,
      code: precheckBlock.code,
      env,
    });

    expect(result.status).toBeGreaterThan(0);
  });
});
