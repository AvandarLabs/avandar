/*
 * Synthetic workspace, mock WebDriver server, and child-process script
 * fixtures for the `runApp` tests. Never runs Cargo, Tauri builds, or real
 * apps.
 */

import { spawn } from "node:child_process";
import { mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DRIVER_RUN_ENV } from "../driverEvidenceHelpers";
import { runApp, runAppCli } from "../runApp";
import type { RunAppOptions } from "../runApp";

/** Synthetic workspace paths created by `createSyntheticDesktopWorkspace`. */
export type SyntheticDesktopWorkspace = {
  workspaceDir: string;
  desktopDir: string;
  testsDir: string;
  evidenceDir: string;
  launchSpecPath: string;
};

/** Builds a valid WDIO env map pointing at the given evidence directory. */
export function makeTestWdioEnv(evidenceDir: string): NodeJS.ProcessEnv {
  return {
    [DRIVER_RUN_ENV.binaryPath]: "/tmp/app/Avandar",
    [DRIVER_RUN_ENV.port]: "45123",
    [DRIVER_RUN_ENV.specPath]: "/tmp/tests/launch.spec.ts",
    [DRIVER_RUN_ENV.userDir]: "/tmp/run/user",
    [DRIVER_RUN_ENV.wdioLogDir]: "/tmp/run/wdio-logs",
    [DRIVER_RUN_ENV.evidenceDir]: evidenceDir,
  };
}

/** Runs `runApp` against a local Node stub script in a synthetic workspace. */
export async function runStubDesktopSpec(
  options: Readonly<{
    workspace: SyntheticDesktopWorkspace;
    scriptPath: string;
    runTimeoutMs?: number;
    overrides?: Readonly<Partial<RunAppOptions>>;
  }>,
): Promise<number> {
  return runApp("aarch64-apple-darwin", "tests/launch.spec.ts", {
    repoRoot: options.workspace.workspaceDir,
    evidenceDir: options.workspace.evidenceDir,
    runTimeoutMs: options.runTimeoutMs ?? 5000,
    buildDriver: async () => {
      return join(options.workspace.workspaceDir, "Avandar");
    },
    runnerCommand: process.execPath,
    runnerArgs: [options.scriptPath],
    ...options.overrides,
  });
}

/** Runs `runAppCli` against a stub script and captures stdout/stderr. */
export async function runStubDesktopCli(
  options: Readonly<{
    workspace: SyntheticDesktopWorkspace;
    argv: readonly string[];
    scriptPath: string;
  }>,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const stdoutChunks: string[] = [];
  const stderrChunks: string[] = [];
  const exitCode = await runAppCli(options.argv, {
    repoRoot: options.workspace.workspaceDir,
    writeStdout: (text) => {
      stdoutChunks.push(text);
    },
    writeStderr: (text) => {
      stderrChunks.push(text);
    },
    runAppFn: (target, spec, opts) => {
      return runApp(target, spec, {
        ...opts,
        buildDriver: async () => {
          return join(options.workspace.workspaceDir, "Avandar");
        },
        runnerCommand: process.execPath,
        runnerArgs: [options.scriptPath],
      });
    },
  });
  return {
    exitCode,
    stdout: stdoutChunks.join(""),
    stderr: stderrChunks.join(""),
  };
}

/** Valid 1x1 PNG pixel encoded as base64 for WebDriver screenshot responses. */
export const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aU6QAAAAASUVORK5CYII=";

/** Creates a synthetic repo workspace containing `apps/desktop/tests/`. */
export async function createSyntheticDesktopWorkspace(
  prefix: string = "avandar-run-app-test-",
): Promise<SyntheticDesktopWorkspace> {
  const workspaceDir = await mkdtemp(join(tmpdir(), prefix));
  const desktopDir = join(workspaceDir, "apps/desktop");
  const testsDir = join(desktopDir, "tests");
  const evidenceDir = join(workspaceDir, "evidence");
  const launchSpecPath = join(testsDir, "launch.spec.ts");
  await Promise.all([
    mkdir(testsDir, { recursive: true }),
    mkdir(evidenceDir, { recursive: true }),
  ]);
  await writeFile(launchSpecPath, "export {};\n", "utf8");
  return { workspaceDir, desktopDir, testsDir, evidenceDir, launchSpecPath };
}

/** Writes a symlink inside `testsDir` targeting a file outside `testsDir`. */
export async function createEscapingSpecSymlink(
  options: Readonly<{ workspaceDir: string; testsDir: string }>,
): Promise<string> {
  const outsideSpec = join(options.workspaceDir, "escaped.spec.ts");
  const linkPath = join(options.testsDir, "linked.spec.ts");
  await writeFile(outsideSpec, "export {};\n", "utf8");
  await symlink(outsideSpec, linkPath);
  return linkPath;
}

/** Writes a child script that logs sensitive strings and exits with code 42. */
export async function writeCrashBeforeConnectScript(
  dir: string,
): Promise<string> {
  const scriptPath = join(dir, "crash-runner.mjs");
  const source = [
    'import { writeFileSync, mkdirSync } from "node:fs";',
    'import { join } from "node:path";',
    "const logDir = process.env.AVANDAR_DRIVER_WDIO_LOG_DIR;",
    "if (logDir) {",
    "  mkdirSync(logDir, { recursive: true });",
    "  writeFileSync(",
    '    join(logDir, "backend.log"),',
    '    "avandar-driver: injected startup crash token=super-secret-value\\n",',
    '    "utf8",',
    "  );",
    "}",
    "process.stderr.write(",
    '  "Fatal crash at /Users/alice/private/repo Authorization: Bearer tok_secret_12345 https://user:pw_999@db.example.invalid/app?api_key=leak_key_88\\n",',
    ");",
    "process.exit(42);",
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

/** Writes a script emitting split-chunk secrets, UTF-8, and huge WDIO logs. */
export async function writeSplitChunkAndHugeLogScript(
  dir: string,
): Promise<string> {
  const scriptPath = join(dir, "split-chunk-runner.mjs");
  const source = [
    'import { mkdirSync, writeFileSync } from "node:fs";',
    'import { join } from "node:path";',
    "const logDir = process.env.AVANDAR_DRIVER_WDIO_LOG_DIR;",
    "mkdirSync(logDir, { recursive: true });",
    'writeFileSync(join(logDir, "huge.log"), "A".repeat(400000), "utf8");',
    'const utf8Bytes = Buffer.from("café ", "utf8");',
    "process.stdout.write(utf8Bytes.subarray(0, 4));",
    "setTimeout(() => {",
    "  process.stdout.write(utf8Bytes.subarray(4));",
    '  process.stdout.write("Authorization: Bear");',
    "  setTimeout(() => {",
    '    process.stdout.write("er split_secret_98765\\n");',
    "    process.exit(1);",
    "  }, 20);",
    "}, 20);",
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

/** Writes a script that exits while a grandchild holds stdout open briefly. */
export async function writeLeakedStdioExitScript(dir: string): Promise<string> {
  const scriptPath = join(dir, "leaked-stdio-runner.mjs");
  const source = [
    'import { spawn } from "node:child_process";',
    'const holder = spawn(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], { stdio: ["ignore", 1, 2] });',
    "holder.unref();",
    'process.stdout.write("flushed-before-exit\\n");',
    "process.exit(7);",
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

const STALLED_STUB_SETUP_LINES: readonly string[] = [
  'import { createServer } from "node:http";',
  'import { spawn } from "node:child_process";',
  'import { readFileSync, writeFileSync } from "node:fs";',
  'import { join } from "node:path";',
  "const port = Number(process.env.AVANDAR_DRIVER_PORT);",
  'const evidencePath = join(process.env.AVANDAR_DRIVER_EVIDENCE_DIR, "evidence.json");',
  "const updateConnectPhase = () => {",
  '  const current = JSON.parse(readFileSync(evidencePath, "utf8"));',
  '  const phases = current.phases.includes("connect") ? current.phases : [...current.phases, "connect"];',
  '  writeFileSync(evidencePath, JSON.stringify({ ...current, phases, finalPhase: "connect", connected: true }, null, 2), "utf8");',
  "};",
];

const STALLED_STUB_ROUTE_LINES: readonly string[] = [
  "const server = createServer((req, res) => {",
  '  res.setHeader("content-type", "application/json");',
  '  if (req.method === "GET" && req.url === "/status") {',
  "    res.end(JSON.stringify({ value: { ready: true } }));",
  "    return;",
  "  }",
  '  if (req.method === "POST" && req.url === "/session") {',
  '    res.end(JSON.stringify({ value: { sessionId: "stub-session", capabilities: {} } }));',
  "    return;",
  "  }",
  '  if (req.method === "GET" && req.url === "/session/stub-session/screenshot") {',
];

const STALLED_STUB_TAIL_LINES: readonly string[] = [
  "    return;",
  "  }",
  '  if (req.method === "DELETE" && req.url === "/session/stub-session") {',
  "    res.end(JSON.stringify({ value: null }));",
  "    return;",
  "  }",
  "  res.statusCode = 404;",
  '  res.end(JSON.stringify({ value: { error: "unknown command" } }));',
  "});",
  'server.listen(port, "127.0.0.1", () => {',
  "  updateConnectPhase();",
  '  process.stdout.write("connected to embedded driver, waiting for interactive element\\n");',
  "});",
  "setInterval(() => {}, 10000);",
];

/** Writes a script that starts an HTTP WebDriver stub and stalls forever. */
export async function writeStalledWebDriverScript(
  options: Readonly<{
    dir: string;
    screenshotMode: "png" | "no-frame";
    grandchildPidFile?: string;
  }>,
): Promise<string> {
  const scriptPath = join(
    options.dir,
    `stalled-${options.screenshotMode}-runner.mjs`,
  );
  const screenshotHandler =
    options.screenshotMode === "png"
      ? `res.end(JSON.stringify({ value: "${SAMPLE_PNG_BASE64}" }));`
      : 'res.statusCode = 404; res.end(JSON.stringify({ value: { error: "no such window", message: "no active renderer frame" } }));';
  const grandchildSnippet =
    options.grandchildPidFile !== undefined
      ? [
          'const sleeper = spawn(process.execPath, ["-e", "setInterval(() => {}, 10000)"], { stdio: "ignore" });',
          `writeFileSync(${JSON.stringify(options.grandchildPidFile)}, String(sleeper.pid), "utf8");`,
        ]
      : [];
  const source = [
    ...STALLED_STUB_SETUP_LINES,
    ...grandchildSnippet,
    ...STALLED_STUB_ROUTE_LINES,
    `    ${screenshotHandler}`,
    ...STALLED_STUB_TAIL_LINES,
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

/** Writes a passing child script that records full phases and a PNG frame. */
export async function writePassingRunnerScript(dir: string): Promise<string> {
  const scriptPath = join(dir, "passing-runner.mjs");
  const source = [
    'import { readFileSync, writeFileSync } from "node:fs";',
    'import { join } from "node:path";',
    "const evidenceDir = process.env.AVANDAR_DRIVER_EVIDENCE_DIR;",
    'const evidencePath = join(evidenceDir, "evidence.json");',
    `const png = Buffer.from("${SAMPLE_PNG_BASE64}", "base64");`,
    'writeFileSync(join(evidenceDir, "launch.png"), png);',
    'const current = JSON.parse(readFileSync(evidencePath, "utf8"));',
    "writeFileSync(",
    "  evidencePath,",
    "  JSON.stringify(",
    "    {",
    "      ...current,",
    '      status: "passed",',
    '      phases: ["launch", "connect", "ready", "interact", "complete"],',
    '      finalPhase: "complete",',
    "      connected: true,",
    "      passedTests: 1,",
    "      failedTests: 0,",
    '      screenshotFile: "launch.png",',
    "      screenshotBytes: png.length,",
    '      activeState: "web-signin",',
    '      observedText: "Welcome back!",',
    "    },",
    "    null,",
    "    2,",
    "  ),",
    '  "utf8",',
    ");",
    'process.stdout.write("launch spec passed\\n");',
  ].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

/** Writes a zero-exit stub script that patches `evidence.json` and exits 0. */
export async function writeZeroExitEvidenceScript(
  options: Readonly<{
    dir: string;
    name: string;
    patch?: Readonly<Record<string, unknown>>;
  }>,
): Promise<string> {
  const scriptPath = join(options.dir, `${options.name}.mjs`);
  const patchLines =
    options.patch !== undefined
      ? [
          'import { readFileSync, writeFileSync } from "node:fs";',
          'import { join } from "node:path";',
          'const evidencePath = join(process.env.AVANDAR_DRIVER_EVIDENCE_DIR, "evidence.json");',
          'const current = JSON.parse(readFileSync(evidencePath, "utf8"));',
          `const patch = ${JSON.stringify(options.patch)};`,
          'writeFileSync(evidencePath, JSON.stringify({ ...current, ...patch }, null, 2), "utf8");',
        ]
      : [];
  const source = [...patchLines, "process.exit(0);"].join("\n");
  await writeFile(scriptPath, `${source}\n`, "utf8");
  return scriptPath;
}

/** Spawns an unrelated Node process to verify cleanup never touches it. */
export function spawnUnrelatedSiblingProcess(): ReturnType<typeof spawn> {
  return spawn(process.execPath, ["-e", "setInterval(() => {}, 10000)"], {
    stdio: "ignore",
  });
}

/** Checks whether a PID is still alive on this host. */
export function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Waits briefly until a PID exits or the deadline expires. */
export async function waitForPidExit(
  options: Readonly<{ pid: number; timeoutMs: number }>,
): Promise<boolean> {
  const deadline = Date.now() + options.timeoutMs;
  const poll = async (): Promise<boolean> => {
    if (!isPidAlive(options.pid)) {
      return true;
    }
    if (Date.now() >= deadline) {
      return false;
    }
    await new Promise<void>((resolvePromise) => {
      setTimeout(resolvePromise, 25);
    });
    return poll();
  };
  return poll();
}
