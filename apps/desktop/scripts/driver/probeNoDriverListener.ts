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
import { getIncumbentPidFromExecutablePath } from "./driverRunHelpers";
import { makeStandinProcessEnv } from "./makeStandinProcessEnv";

const DEFAULT_LISTENER_OBSERVATION_MS = 2500;
const LISTENER_POLL_INTERVAL_MS = 100;

class EarlyReleaseExitError extends Error {}

type PortCheckOptions = {
  child: ReturnType<typeof spawn>;
  driverPort: number;
  getSpawnError: () => Error | undefined;
};

type PortObservationOptions = PortCheckOptions & { observationMs: number };

async function _assertPortCheckStep(
  options: Readonly<PortCheckOptions>,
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
  options: Readonly<PortObservationOptions>,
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
  const { args = [] } = options;
  const child = spawn(options.executablePath, [...args], {
    env: {
      ...makeStandinProcessEnv({}),
      ...makeIsolatedUserHomeEnv({ userDir: options.isolatedHome }),
      TAURI_WEBDRIVER_PORT: String(options.driverPort),
      WDIO_EMBEDDED_SERVER: "true",
    },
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
  incumbentPidBeforeLaunch: number | undefined;
  readOwner: typeof getIncumbentPidFromExecutablePath;
};

async function _rethrowReleaseProbeFailure(
  options: Readonly<RethrowReleaseProbeFailureOptions>,
): Promise<never> {
  if (
    options.error instanceof EarlyReleaseExitError &&
    options.child.exitCode === 0 &&
    options.incumbentPidBeforeLaunch !== undefined &&
    (await options.readOwner(options.executablePath)) ===
      options.incumbentPidBeforeLaunch
  ) {
    throw new Error(
      "Avandar is already running. Close it before checking the release.",
    );
  }
  throw options.error;
}

type ObserveReleaseProbeOptions = PortObservationOptions & {
  executablePath: string;
  incumbentPidBeforeLaunch: number | undefined;
  readOwner: typeof getIncumbentPidFromExecutablePath;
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
      incumbentPidBeforeLaunch: options.incumbentPidBeforeLaunch,
      readOwner: options.readOwner,
    });
  }
}

/**
 * Verifies the isolated release stays running and the requested driver port
 * stays closed throughout the observation checks. Terminates the spawned
 * process after the check.
 */
export async function probeNoDriverListener(
  options: Readonly<{
    executablePath: string;
    args?: readonly string[];
    readIncumbent?: typeof getIncumbentPidFromExecutablePath;
    observationMs?: number;
  }>,
): Promise<void> {
  const driverPort = await allocateFreeLoopbackPort();
  const isolatedHome = await mkdtemp(join(tmpdir(), "avandar-release-probe-"));
  await provisionIsolatedUserHome(isolatedHome);
  const { readIncumbent: readOwner = getIncumbentPidFromExecutablePath } =
    options;
  const incumbentPidBeforeLaunch = await readOwner(options.executablePath);
  const spawned = _spawnReleaseProbe({
    executablePath: options.executablePath,
    args: options.args,
    isolatedHome,
    driverPort,
  });

  try {
    const { observationMs = DEFAULT_LISTENER_OBSERVATION_MS } = options;
    await _observeReleaseProbe({
      child: spawned.child,
      driverPort,
      observationMs,
      getSpawnError: spawned.getSpawnError,
      executablePath: options.executablePath,
      incumbentPidBeforeLaunch,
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
