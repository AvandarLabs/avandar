import { execFile, spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { createConnection, createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { getMacArchFromTarget } from "./buildDriver";
import { runCheckedCommand } from "./driverFileHelpers";
import { makeStandinProcessEnv } from "./driverStageHelpers";
import {
  inspectCargoGraph,
  RELEASE_FRONTEND_STANDIN_ENV,
} from "./releaseGraphHelpers";
import {
  inspectBundleFiles,
  inspectExternalReleaseInputs,
  parseAndInspectInfoPlist,
} from "./releaseInspectHelpers";
import type { DriverTargetTriple } from "./driverStageHelpers";

export { RELEASE_FRONTEND_STANDIN_ENV };

/** Additional release-source paths verified alongside the `.app` bundle. */
export type VerifyReleaseOptions = {
  capabilitiesDir?: string;
  frontendDistDir?: string;
};

/** Options for building and verifying a pristine local desktop release. */
export type BuildAndVerifyReleaseOptions = {
  target: DriverTargetTriple;
  repoRoot?: string;
  observationMs?: number;
};

const DEFAULT_LISTENER_OBSERVATION_MS = 2500;
const LISTENER_POLL_INTERVAL_MS = 100;
const CHILD_EXIT_GRACE_MS = 2000;
const execFileAsync = promisify(execFile);

function _getDefaultRepoRoot(): string {
  const currentFileDir = dirname(fileURLToPath(import.meta.url));
  return resolve(currentFileDir, "../../../..");
}

async function _allocateFreeLoopbackPort(): Promise<number> {
  return new Promise<number>((resolvePromise, rejectPromise) => {
    const server = createServer();
    server.once("error", (error) => {
      rejectPromise(error);
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        server.close(() => {
          rejectPromise(new Error("Unable to allocate a free loopback port"));
        });
        return;
      }
      const { port } = address;
      server.close((closeError) => {
        if (closeError !== undefined) {
          rejectPromise(closeError);
          return;
        }
        resolvePromise(port);
      });
    });
  });
}

async function _isLoopbackPortAccepting(port: number): Promise<boolean> {
  return new Promise<boolean>((resolvePromise) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    const finish = (accepted: boolean): void => {
      socket.removeAllListeners();
      socket.destroy();
      resolvePromise(accepted);
    };
    socket.setTimeout(150, () => {
      finish(false);
    });
    socket.once("connect", () => {
      finish(true);
    });
    socket.once("error", () => {
      finish(false);
    });
  });
}

async function _delay(milliseconds: number): Promise<void> {
  await new Promise<void>((resolvePromise) => {
    setTimeout(resolvePromise, milliseconds);
  });
}

async function _terminateChildProcess(
  child: ReturnType<typeof spawn>,
): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  await new Promise<void>((resolvePromise) => {
    const killTimer = setTimeout(() => {
      child.kill("SIGKILL");
    }, CHILD_EXIT_GRACE_MS);
    child.once("exit", () => {
      clearTimeout(killTimer);
      resolvePromise();
    });
    child.kill("SIGTERM");
  });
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
    const spawnError = options.getSpawnError();
    if (spawnError !== undefined) {
      throw new Error(
        `Release executable failed to launch for driver port probe: ${spawnError.message}`,
      );
    }
    if (await _isLoopbackPortAccepting(options.driverPort)) {
      throw new Error(
        `Release guard rejected executable: test driver listener bound port ${options.driverPort} when TAURI_WEBDRIVER_PORT was requested`,
      );
    }
    if (options.child.exitCode !== null || options.child.signalCode !== null) {
      throw new Error(
        `Release executable exited before driver port observation completed (exit=${String(options.child.exitCode)} signal=${String(options.child.signalCode)})`,
      );
    }
    await _delay(LISTENER_POLL_INTERVAL_MS);
  }
  if (options.child.exitCode !== null || options.child.signalCode !== null) {
    throw new Error(
      `Release executable exited before driver port observation completed (exit=${String(options.child.exitCode)} signal=${String(options.child.signalCode)})`,
    );
  }
  if (await _isLoopbackPortAccepting(options.driverPort)) {
    throw new Error(
      `Release guard rejected executable: test driver listener bound port ${options.driverPort} when TAURI_WEBDRIVER_PORT was requested`,
    );
  }
}

async function _findSingleReleaseApp(macOsBundleDir: string): Promise<string> {
  const appEntries = (
    await readdir(macOsBundleDir, { withFileTypes: true })
  ).filter((entry) => {
    return entry.isDirectory() && entry.name.endsWith(".app");
  });
  if (appEntries.length !== 1) {
    throw new Error(
      `Expected one release .app bundle in ${macOsBundleDir}, found ${appEntries.length}`,
    );
  }
  return join(macOsBundleDir, appEntries[0].name);
}

async function _readLockedCargoGraph(hostSrcTauriDir: string): Promise<string> {
  const { stdout } = await execFileAsync(
    "cargo",
    [
      "metadata",
      "--manifest-path",
      join(hostSrcTauriDir, "Cargo.toml"),
      "--format-version",
      "1",
      "--locked",
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  return stdout;
}

/**
 * Fails closed when a macOS release `.app` bundle or its resolved Cargo graph
 * contains any test driver crate, instrumentation marker, test ACL permission,
 * test identifier, development address, or missing evidence.
 *
 * Used by local release-guard checks and desktop verification gates to ensure
 * no driver-bearing build can ever be mislabeled or shipped as a release.
 */
export async function verifyRelease(
  bundle: string,
  graph: string,
  options: Readonly<VerifyReleaseOptions> = {},
): Promise<void> {
  const violations: string[] = [];
  violations.push(...(await inspectCargoGraph(graph)));

  let isBundleDirectory = false;
  try {
    isBundleDirectory = (await stat(bundle)).isDirectory();
  } catch {
    isBundleDirectory = false;
  }
  if (!isBundleDirectory) {
    violations.push(`missing release .app bundle directory: ${bundle}`);
  } else {
    const plistResult = await parseAndInspectInfoPlist(
      join(bundle, "Contents/Info.plist"),
    );
    violations.push(...plistResult.violations);
    if (plistResult.metadata !== undefined) {
      violations.push(
        ...(await inspectBundleFiles({
          bundlePath: bundle,
          executableName: plistResult.metadata.executableName,
          bundleIdentifier: plistResult.metadata.bundleIdentifier,
        })),
      );
    }
  }
  violations.push(...(await inspectExternalReleaseInputs(options)));

  if (violations.length > 0) {
    throw new Error(
      `Release guard rejected bundle (${violations.length} violation(s)):\n- ${violations.join("\n- ")}`,
    );
  }
}

/**
 * Launches a release executable with `TAURI_WEBDRIVER_PORT` requested in an
 * isolated environment and verifies no listener binds that port before
 * terminating only that spawned process.
 */
export async function probeNoDriverListener(
  options: Readonly<{
    executablePath: string;
    args?: readonly string[];
    observationMs?: number;
  }>,
): Promise<void> {
  const driverPort = await _allocateFreeLoopbackPort();
  const isolatedHome = await mkdtemp(join(tmpdir(), "avandar-release-probe-"));
  const childEnv: NodeJS.ProcessEnv = {
    ...makeStandinProcessEnv({}),
    HOME: isolatedHome,
    TMPDIR: isolatedHome,
    XDG_CONFIG_HOME: join(isolatedHome, "config"),
    XDG_DATA_HOME: join(isolatedHome, "data"),
    XDG_CACHE_HOME: join(isolatedHome, "cache"),
    TAURI_WEBDRIVER_PORT: String(driverPort),
    WDIO_EMBEDDED_SERVER: "true",
  };
  const child = spawn(options.executablePath, [...(options.args ?? [])], {
    env: childEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.resume();
  child.stderr?.resume();
  let spawnError: Error | undefined;
  child.once("error", (error) => {
    spawnError = error;
  });

  try {
    await _assertPortStaysClosed({
      child,
      driverPort,
      observationMs: options.observationMs ?? DEFAULT_LISTENER_OBSERVATION_MS,
      getSpawnError: () => {
        return spawnError;
      },
    });
  } finally {
    await _terminateChildProcess(child);
    child.stdout?.destroy();
    child.stderr?.destroy();
    await rm(isolatedHome, { recursive: true, force: true });
  }
}

async function _getHostFrontendDistDir(
  hostSrcTauriDir: string,
): Promise<string | undefined> {
  const hostConfig = JSON.parse(
    await readFile(join(hostSrcTauriDir, "tauri.conf.json"), "utf8"),
  ) as { build?: { frontendDist?: string } };
  if (typeof hostConfig.build?.frontendDist !== "string") {
    return undefined;
  }
  return resolve(hostSrcTauriDir, hostConfig.build.frontendDist);
}

async function _buildPristineReleaseBundle(
  options: Readonly<{
    desktopDir: string;
    target: DriverTargetTriple;
  }>,
): Promise<string> {
  const releaseTargetDir = resolve(
    options.desktopDir,
    "build/release-guard-target",
    options.target,
  );
  await runCheckedCommand({
    command: resolve(options.desktopDir, "node_modules/.bin/tauri"),
    args: [
      "build",
      "--target",
      options.target,
      "--bundles",
      "app",
      "--no-sign",
      "--config",
      '{"build":{"devUrl":null}}',
    ],
    cwd: options.desktopDir,
    env: {
      ...makeStandinProcessEnv(RELEASE_FRONTEND_STANDIN_ENV),
      CARGO_TARGET_DIR: releaseTargetDir,
    },
  });
  return _findSingleReleaseApp(
    resolve(releaseTargetDir, options.target, "release/bundle/macos"),
  );
}

/**
 * Builds an unmodified release `.app` from `apps/desktop/src-tauri` using
 * non-routable RFC 2606 stand-in Vite URLs, runs `verifyRelease` against the
 * pristine bundle and Cargo graph, and verifies no driver port opens on launch.
 */
export async function buildAndVerifyRelease(
  options: Readonly<BuildAndVerifyReleaseOptions>,
): Promise<{ bundlePath: string; executablePath: string }> {
  getMacArchFromTarget(options.target);
  const repoRoot = options.repoRoot ?? _getDefaultRepoRoot();
  const desktopDir = resolve(repoRoot, "apps/desktop");
  const hostSrcTauriDir = resolve(desktopDir, "src-tauri");
  const bundlePath = await _buildPristineReleaseBundle({
    desktopDir,
    target: options.target,
  });
  const plistResult = await parseAndInspectInfoPlist(
    join(bundlePath, "Contents/Info.plist"),
  );
  if (plistResult.metadata === undefined) {
    throw new Error(
      `Release bundle Info.plist is incomplete: ${plistResult.violations.join("; ")}`,
    );
  }
  const [frontendDistDir, graphJson] = await Promise.all([
    _getHostFrontendDistDir(hostSrcTauriDir),
    _readLockedCargoGraph(hostSrcTauriDir),
  ]);
  await verifyRelease(bundlePath, graphJson, {
    capabilitiesDir: join(hostSrcTauriDir, "capabilities"),
    frontendDistDir,
  });
  const executablePath = join(
    bundlePath,
    "Contents/MacOS",
    plistResult.metadata.executableName,
  );
  await probeNoDriverListener({
    executablePath,
    observationMs: options.observationMs,
  });
  return { bundlePath, executablePath };
}
