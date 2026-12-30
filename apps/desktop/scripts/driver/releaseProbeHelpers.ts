/*
 * Release-executable driver-port probe used by the desktop release guard.
 */

import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  allocateFreeLoopbackPort,
  isLoopbackPortAccepting,
  terminateChildProcess,
} from "./driverFileHelpers";
import {
  makeIsolatedUserHomeEnv,
  provisionIsolatedUserHome,
} from "./driverIsolationHelpers";
import { readIncumbentPid } from "./driverRunHelpers";
import { makeStandinProcessEnv } from "./makeStandinProcessEnv";

const DEFAULT_LISTENER_OBSERVATION_MS = 2500;
const LISTENER_POLL_INTERVAL_MS = 100;

class EarlyReleaseExitError extends Error {}

async function _assertPortCheckStep(
  options: Readonly<{
    child: ReturnType<typeof spawn>;
    driverPort: number;
    getSpawnError: () => Error | undefined;
  }>,
): Promise<void> {
  const spawnError = options.getSpawnError();
  if (spawnError !== undefined) {
    throw new Error(
      `Release executable failed to launch for driver port probe: ${spawnError.message}`,
    );
  }
  if (await isLoopbackPortAccepting(options.driverPort)) {
    throw new Error(
      `Release guard rejected executable: test driver listener bound port ${options.driverPort} when TAURI_WEBDRIVER_PORT was requested`,
    );
  }
  if (options.child.exitCode !== null || options.child.signalCode !== null) {
    throw new EarlyReleaseExitError(
      `Release executable exited before driver port observation completed (exit=${String(options.child.exitCode)} signal=${String(options.child.signalCode)})`,
    );
  }
}

async function _assertPortStaysClosed(
  options: Readonly<{
    child: ReturnType<typeof spawn>;
    driverPort: number;
    observationMs: number;
    getSpawnError: () => Error | undefined;
  }>,
): Promise<void> {
  const deadline = Date.now() + options.observationMs;
  while (Date.now() < deadline) {
    await _assertPortCheckStep(options);
    await new Promise<void>((resolvePromise) => {
      setTimeout(resolvePromise, LISTENER_POLL_INTERVAL_MS);
    });
  }
  await _assertPortCheckStep(options);
}

function _buildProbeEnv(
  options: Readonly<{ isolatedHome: string; driverPort: number }>,
): NodeJS.ProcessEnv {
  const { isolatedHome, driverPort } = options;
  return {
    ...makeStandinProcessEnv({}),
    ...makeIsolatedUserHomeEnv({ userDir: isolatedHome }),
    TAURI_WEBDRIVER_PORT: String(driverPort),
    WDIO_EMBEDDED_SERVER: "true",
  };
}

function _spawnReleaseProbe(
  options: Readonly<{
    executablePath: string;
    args?: readonly string[];
    isolatedHome: string;
    driverPort: number;
  }>,
): {
  child: ReturnType<typeof spawn>;
  getSpawnError: () => Error | undefined;
} {
  const child = spawn(options.executablePath, [...(options.args ?? [])], {
    env: _buildProbeEnv({
      isolatedHome: options.isolatedHome,
      driverPort: options.driverPort,
    }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.resume();
  child.stderr?.resume();
  let spawnError: Error | undefined;
  child.once("error", (error) => {
    spawnError = error;
  });
  return {
    child,
    getSpawnError: () => {
      return spawnError;
    },
  };
}

type RethrowReleaseProbeFailureOptions = {
  error: unknown;
  child: ReturnType<typeof spawn>;
  executablePath: string;
  before: number | undefined;
  readOwner: typeof readIncumbentPid;
};

async function _rethrowReleaseProbeFailure(
  options: Readonly<RethrowReleaseProbeFailureOptions>,
): Promise<never> {
  if (
    options.error instanceof EarlyReleaseExitError &&
    options.child.exitCode === 0 &&
    options.before !== undefined &&
    (await options.readOwner(options.executablePath)) === options.before
  ) {
    throw new Error(
      "Avandar is already running. Close it before checking the release.",
    );
  }
  throw options.error;
}

type ObserveReleaseProbeOptions = {
  child: ReturnType<typeof spawn>;
  driverPort: number;
  observationMs: number;
  getSpawnError: () => Error | undefined;
  executablePath: string;
  before: number | undefined;
  readOwner: typeof readIncumbentPid;
};

async function _observeReleaseProbe(
  options: Readonly<ObserveReleaseProbeOptions>,
): Promise<void> {
  try {
    if (options.child.pid === undefined) {
      await new Promise<void>((resolvePromise) => {
        setImmediate(resolvePromise);
      });
    }
    await _assertPortStaysClosed({
      child: options.child,
      driverPort: options.driverPort,
      observationMs: options.observationMs,
      getSpawnError: options.getSpawnError,
    });
  } catch (error) {
    await _rethrowReleaseProbeFailure({
      error,
      child: options.child,
      executablePath: options.executablePath,
      before: options.before,
      readOwner: options.readOwner,
    });
  }
}

/**
 * Launches a release executable with `TAURI_WEBDRIVER_PORT` requested in an
 * isolated environment and verifies no listener binds that port before
 * terminating only that spawned process.
 *
 * Called by `buildAndVerifyRelease` (and release-guard tests) after static
 * bundle verification succeeds.
 */
export async function probeNoDriverListener(
  options: Readonly<{
    executablePath: string;
    args?: readonly string[];
    readIncumbent?: typeof readIncumbentPid;
    observationMs?: number;
  }>,
): Promise<void> {
  const driverPort = await allocateFreeLoopbackPort();
  const isolatedHome = await mkdtemp(join(tmpdir(), "avandar-release-probe-"));
  await provisionIsolatedUserHome(isolatedHome);
  const readOwner = options.readIncumbent ?? readIncumbentPid;
  const before = await readOwner(options.executablePath);
  const spawned = _spawnReleaseProbe({
    executablePath: options.executablePath,
    args: options.args,
    isolatedHome,
    driverPort,
  });

  try {
    await _observeReleaseProbe({
      child: spawned.child,
      driverPort,
      observationMs: options.observationMs ?? DEFAULT_LISTENER_OBSERVATION_MS,
      getSpawnError: spawned.getSpawnError,
      executablePath: options.executablePath,
      before,
      readOwner,
    });
  } finally {
    if (spawned.getSpawnError() === undefined) {
      await terminateChildProcess(spawned.child);
    }
    spawned.child.stdout?.destroy();
    spawned.child.stderr?.destroy();
    await rm(isolatedHome, { recursive: true, force: true });
  }
}
