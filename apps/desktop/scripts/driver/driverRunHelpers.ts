/*
 * Bounded runner execution, process-group cleanup, and direct WebDriver
 * screenshot fallback helpers for the desktop driver runner.
 */

import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  DEFAULT_SCREENSHOT_FILENAME,
  sanitizeDriverText,
} from "./driverEvidenceHelpers";
import { terminateChildProcess } from "./driverFileHelpers";
import type { ChildProcess } from "node:child_process";

/** Result of capturing a fallback screenshot via the embedded WebDriver API. */
export type FallbackScreenshotResult = {
  screenshotFile?: string;
  screenshotBytes: number;
  screenshotReason?: string;
};

/** Outcome of a bounded driver runner subprocess invocation. */
export type RunnerOutcome = {
  exitCode: number;
  timedOut: boolean;
  spawnError?: string;
  outputChunks: string[];
};

/** Options controlling bounded execution of the desktop WDIO runner process. */
export type BoundedRunnerOptions = {
  command: string;
  args: readonly string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  runTimeoutMs: number;
  detached: boolean;
  onChildSpawned?: (pid: number | undefined) => void;
};

const GROUP_EXIT_GRACE_MS = 1500;
const GROUP_KILL_WAIT_MS = 500;
const DEFAULT_FALLBACK_TIMEOUT_MS = 2500;
const MAX_CAPTURED_LOG_BYTES = 262144;
const TIMEOUT_EXIT_CODE = 124;

function _trySignalGroup(
  options: Readonly<{ pgid: number; signal: NodeJS.Signals | 0 }>,
): boolean {
  try {
    process.kill(-options.pgid, options.signal);
    return true;
  } catch {
    return false;
  }
}

async function _waitForGroupExit(
  options: Readonly<{ pgid: number; timeoutMs: number }>,
): Promise<boolean> {
  const deadline = Date.now() + options.timeoutMs;
  const poll = async (): Promise<boolean> => {
    if (!_trySignalGroup({ pgid: options.pgid, signal: 0 })) {
      return true;
    }
    if (Date.now() >= deadline) {
      return false;
    }
    await new Promise<void>((resolvePromise) => {
      setTimeout(resolvePromise, 40);
    });
    return poll();
  };
  return poll();
}

function _extractWebDriverErrorMessage(payload: unknown): string | undefined {
  if (typeof payload !== "object" || payload === null) {
    return undefined;
  }
  const value = (payload as Record<string, unknown>).value;
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const message =
    typeof record.message === "string" ? record.message : undefined;
  const errorCode = typeof record.error === "string" ? record.error : undefined;
  if (message !== undefined && errorCode !== undefined) {
    return `${errorCode}: ${message}`;
  }
  return message ?? errorCode;
}

async function _fetchJson(
  options: Readonly<{
    url: string;
    method: "GET" | "POST" | "DELETE";
    body?: string;
    timeoutMs: number;
  }>,
): Promise<{ ok: boolean; status: number; payload: unknown }> {
  const response = await fetch(options.url, {
    method: options.method,
    headers:
      options.body !== undefined
        ? { "content-type": "application/json" }
        : undefined,
    body: options.body,
    signal: AbortSignal.timeout(options.timeoutMs),
  });
  const payload = (await response.json().catch(() => undefined)) as unknown;
  return { ok: response.ok, status: response.status, payload };
}

async function _openFallbackSession(
  options: Readonly<{ baseUrl: string; timeoutMs: number }>,
): Promise<{ sessionId?: string; reason?: string }> {
  const statusRes = await _fetchJson({
    url: `${options.baseUrl}/status`,
    method: "GET",
    timeoutMs: options.timeoutMs,
  });
  const ready = (statusRes.payload as { value?: { ready?: boolean } })?.value
    ?.ready;
  if (!statusRes.ok || ready !== true) {
    return {
      reason:
        "Embedded WebDriver server was not ready on loopback port; no renderer frame existed.",
    };
  }
  const sessionRes = await _fetchJson({
    url: `${options.baseUrl}/session`,
    method: "POST",
    body: JSON.stringify({ capabilities: { alwaysMatch: {} } }),
    timeoutMs: options.timeoutMs,
  });
  const record = sessionRes.payload as {
    sessionId?: string;
    value?: { sessionId?: string };
  };
  const sessionId = record?.value?.sessionId ?? record?.sessionId;
  if (!sessionRes.ok || typeof sessionId !== "string" || sessionId.length === 0) {
    const detail =
      _extractWebDriverErrorMessage(sessionRes.payload) ??
      `HTTP ${sessionRes.status}`;
    return {
      reason: sanitizeDriverText(
        `Unable to open fallback WebDriver session for screenshot: ${detail}`,
      ),
    };
  }
  return { sessionId };
}

type ReadSessionScreenshotOptions = {
  baseUrl: string;
  sessionId: string;
  evidenceDir: string;
  filename: string;
  timeoutMs: number;
};

async function _readSessionScreenshot(
  options: Readonly<ReadSessionScreenshotOptions>,
): Promise<FallbackScreenshotResult> {
  const shotRes = await _fetchJson({
    url: `${options.baseUrl}/session/${encodeURIComponent(options.sessionId)}/screenshot`,
    method: "GET",
    timeoutMs: options.timeoutMs,
  });
  const base64Value = (shotRes.payload as { value?: unknown })?.value;
  if (!shotRes.ok || typeof base64Value !== "string" || base64Value.length === 0) {
    const detail =
      _extractWebDriverErrorMessage(shotRes.payload) ??
      `HTTP ${shotRes.status}`;
    return {
      screenshotBytes: 0,
      screenshotReason: sanitizeDriverText(
        `Fallback screenshot unavailable (no active frame): ${detail}`,
      ),
    };
  }
  const pngBytes = Buffer.from(base64Value, "base64");
  await mkdir(options.evidenceDir, { recursive: true });
  await writeFile(join(options.evidenceDir, options.filename), pngBytes);
  return { screenshotFile: options.filename, screenshotBytes: pngBytes.length };
}

function _awaitRunnerOutcome(
  options: Readonly<{
    child: ChildProcess;
    runTimeoutMs: number;
    outputChunks: string[];
  }>,
): Promise<RunnerOutcome> {
  return new Promise<RunnerOutcome>((resolvePromise) => {
    let settled = false;
    const finish = (result: RunnerOutcome): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeoutId);
      resolvePromise(result);
    };
    const timeoutId = setTimeout(() => {
      finish({
        exitCode: TIMEOUT_EXIT_CODE,
        timedOut: true,
        outputChunks: options.outputChunks,
      });
    }, options.runTimeoutMs);
    options.child.once("error", (error) => {
      finish({
        exitCode: 1,
        timedOut: false,
        spawnError: error.message,
        outputChunks: options.outputChunks,
      });
    });
    options.child.once("exit", (code, signal) => {
      const normalized = code === null ? 1 : code;
      finish({
        exitCode: signal !== null && normalized === 0 ? 1 : normalized,
        timedOut: false,
        outputChunks: options.outputChunks,
      });
    });
  });
}

/** Spawns a driver runner child and races exit/error against a timeout. */
export async function runBoundedRunnerProcess(
  options: Readonly<BoundedRunnerOptions>,
): Promise<{ child: ChildProcess; outcome: RunnerOutcome }> {
  const child = spawn(options.command, [...options.args], {
    cwd: options.cwd,
    env: options.env,
    detached: options.detached,
    stdio: ["ignore", "pipe", "pipe"],
  });
  options.onChildSpawned?.(child.pid);
  const outputChunks: string[] = [];
  let capturedBytes = 0;
  const onOutputChunk = (chunk: Buffer): void => {
    if (capturedBytes >= MAX_CAPTURED_LOG_BYTES) {
      return;
    }
    const text = chunk
      .subarray(0, MAX_CAPTURED_LOG_BYTES - capturedBytes)
      .toString("utf8");
    capturedBytes += Buffer.byteLength(text, "utf8");
    outputChunks.push(text);
  };
  child.stdout?.on("data", onOutputChunk);
  child.stderr?.on("data", onOutputChunk);
  const outcome = await _awaitRunnerOutcome({
    child,
    runTimeoutMs: options.runTimeoutMs,
    outputChunks,
  });
  return { child, outcome };
}

/** Terminates only this run's spawned child process or POSIX process group. */
export async function terminateProcessTree(
  options: Readonly<{ child: ChildProcess; detached: boolean }>,
): Promise<void> {
  const { child, detached } = options;
  const pid = child.pid;
  if (pid === undefined) {
    return;
  }
  if (
    detached &&
    process.platform !== "win32" &&
    pid > 0 &&
    pid !== process.pid &&
    _trySignalGroup({ pgid: pid, signal: "SIGTERM" })
  ) {
    const exited = await _waitForGroupExit({
      pgid: pid,
      timeoutMs: GROUP_EXIT_GRACE_MS,
    });
    if (!exited) {
      _trySignalGroup({ pgid: pid, signal: "SIGKILL" });
      await _waitForGroupExit({ pgid: pid, timeoutMs: GROUP_KILL_WAIT_MS });
    }
  }
  await terminateChildProcess(child);
}

/** Attempts a bounded direct WebDriver screenshot capture on a live port. */
export async function tryCaptureFallbackScreenshot(
  options: Readonly<{
    port: number;
    evidenceDir: string;
    filename?: string;
    timeoutMs?: number;
  }>,
): Promise<FallbackScreenshotResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FALLBACK_TIMEOUT_MS;
  const filename = options.filename ?? DEFAULT_SCREENSHOT_FILENAME;
  const baseUrl = `http://127.0.0.1:${options.port}`;
  let sessionId: string | undefined;
  try {
    const opened = await _openFallbackSession({ baseUrl, timeoutMs });
    if (opened.sessionId === undefined) {
      return { screenshotBytes: 0, screenshotReason: opened.reason };
    }
    sessionId = opened.sessionId;
    return await _readSessionScreenshot({
      baseUrl,
      sessionId,
      evidenceDir: options.evidenceDir,
      filename,
      timeoutMs,
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      screenshotBytes: 0,
      screenshotReason: sanitizeDriverText(
        `Unable to capture fallback screenshot: ${detail}`,
      ),
    };
  } finally {
    if (sessionId !== undefined) {
      await _fetchJson({
        url: `${baseUrl}/session/${encodeURIComponent(sessionId)}`,
        method: "DELETE",
        timeoutMs: 800,
      }).catch(() => undefined);
    }
  }
}
