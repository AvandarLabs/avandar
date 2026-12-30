import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient";
import { getSyncPendingOutcomesFromStatusPayload } from "../../../packages/shared/sync/src/bindCrud";
import { installBrowserSyncHost } from "./syncTestHostBrowser";
import {
  assertLoopbackDbUrl,
  fetchSyncHostJson,
  getLocalDatabaseUrlFromRepo,
  spawnSyncHostProcess,
  SyncTestHostRequestError,
  waitForSyncHostExit,
} from "./syncTestHostClient";
import { installOfflineSupabaseGate } from "./syncTestHostOfflineGate";
import type {
  Operation,
  Read,
  SyncRow,
} from "../../../packages/shared/sync/src/bindCrud";
import type {
  BrowserSyncHostConfig,
  OfflineGateContextLike,
  OfflineGateRouteLike,
  OfflineSupabaseGate,
  RunningSyncHostProcess,
  StartSyncHostOptions,
  SyncHostCoreStatus,
  SyncHostProcessConfig,
  SyncHostStatusResponse,
  SyncOperationRecord,
  SyncTestHostPageLike,
  SyncTestHostRequestErrorOptions,
  TestHost,
} from "./syncTestHostTypes";

export { installOfflineSupabaseGate, SyncTestHostRequestError };
export type {
  BrowserSyncHostConfig,
  OfflineGateContextLike,
  OfflineGateRouteLike,
  OfflineSupabaseGate,
  StartSyncHostOptions,
  SyncHostCoreStatus,
  SyncHostStatusResponse,
  SyncOperationRecord,
  SyncTestHostPageLike,
  SyncTestHostRequestErrorOptions,
  TestHost,
};

const DEFAULT_POLL_INTERVAL_MS = 500;
const DEFAULT_BOUND_TABLES = ["comments"] as const;

/** Paths shared by `buildSyncTestHostBinary` and `startSyncHost`. */
export type SyncTestHostPaths = {
  repoRoot: string;
  manifestPath: string;
  targetDir: string;
  binaryPath: string;
};

/**
 * Overrides for exercising `buildSyncTestHostBinary` without running Cargo or
 * checking the local filesystem.
 */
export type BuildSyncTestHostBinaryOptions = {
  repoRoot?: string;
  cargoTargetDir?: string;
  platform?: NodeJS.Platform;
  runCargo?: (
    options: Readonly<{ args: readonly string[]; cwd: string }>,
  ) => void;
  hasBinary?: (binaryPath: string) => boolean;
};

type MutableHostState = {
  config: SyncHostProcessConfig;
  boundPort: number;
  boundUrl: string;
  isDisconnected: boolean;
  running: RunningSyncHostProcess | undefined;
};

/**
 * Gets the Cargo and binary paths that `buildSyncTestHostBinary` and
 * `startSyncHost` use for the configured target directory.
 */
export function makeSyncTestHostPathsFromConfig(
  config?: Readonly<{
    repoRoot?: string;
    cargoTargetDir?: string;
    platform?: NodeJS.Platform;
  }>,
): SyncTestHostPaths {
  const repoRoot =
    config?.repoRoot ??
    resolve(fileURLToPath(new URL(".", import.meta.url)), "../../..");
  const cargoTargetDir = (
    config?.cargoTargetDir ?? process.env.CARGO_TARGET_DIR
  )?.trim();
  const targetDir = cargoTargetDir
    ? resolve(repoRoot, cargoTargetDir)
    : join(repoRoot, "packages/shared/sync/test-host/target");
  const binaryName =
    (config?.platform ?? process.platform) === "win32"
      ? "sync-test-host.exe"
      : "sync-test-host";

  return {
    repoRoot,
    manifestPath: join(repoRoot, "packages/shared/sync/test-host/Cargo.toml"),
    targetDir,
    binaryPath: join(targetDir, "debug", binaryName),
  };
}

/** Makes the Cargo arguments used by `buildSyncTestHostBinary`. */
export function makeCargoBuildArgsFromSyncTestHostPaths(
  paths: Readonly<Pick<SyncTestHostPaths, "manifestPath" | "targetDir">>,
): readonly string[] {
  return [
    "build",
    "--locked",
    "--manifest-path",
    paths.manifestPath,
    "--target-dir",
    paths.targetDir,
    "--bin",
    "sync-test-host",
  ];
}

function _buildHostProcessConfig(
  options: Readonly<StartSyncHostOptions>,
): SyncHostProcessConfig {
  const { repoRoot, binaryPath } = makeSyncTestHostPathsFromConfig();
  if (!existsSync(binaryPath)) {
    throw new Error(`Missing sync-test-host binary at ${binaryPath}.`);
  }
  const tempDir = mkdtempSync(join(tmpdir(), "avandar-sync-host-"));
  try {
    return {
      binaryPath,
      dbUrl: options.databaseUrl
        ? assertLoopbackDbUrl(options.databaseUrl)
        : getLocalDatabaseUrlFromRepo(repoRoot),
      tempDir,
      dbPath: join(tempDir, "workspace.sqlite"),
      workspaceId: options.workspaceId,
      personId: options.personId,
      pageToken: randomBytes(32).toString("hex"),
      controlToken: randomBytes(32).toString("hex"),
      allowedOrigin: options.allowedOrigin,
      pollIntervalMs: options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS,
    };
  } catch (error) {
    rmSync(tempDir, { recursive: true, force: true });
    throw error;
  }
}

function _requireRunningHost(
  state: Readonly<MutableHostState>,
): RunningSyncHostProcess {
  if (!state.running) {
    throw new Error("sync-test-host is not running.");
  }
  return state.running;
}

function _sendControlRequest<T>(options: {
  state: Readonly<MutableHostState>;
  method: "GET" | "POST";
  path: string;
  body?: unknown;
}): Promise<T> {
  return fetchSyncHostJson<T>({
    url: `${_requireRunningHost(options.state).url}${options.path}`,
    method: options.method,
    tokenHeader: "X-Sync-Control-Token",
    token: options.state.config.controlToken,
    body: options.body,
  });
}

function _createHostConnectionMethods(
  state: MutableHostState,
): Pick<TestHost, "disconnect" | "disconnectAfterApply" | "reconnect"> {
  return {
    disconnect: async () => {
      await _sendControlRequest({
        state,
        method: "POST",
        path: "/control/disconnect",
        body: {},
      });
      state.isDisconnected = true;
    },
    disconnectAfterApply: async () => {
      await _sendControlRequest({
        state,
        method: "POST",
        path: "/control/disconnect-after-apply",
        body: {},
      });
    },
    reconnect: async () => {
      await _sendControlRequest({
        state,
        method: "POST",
        path: "/control/reconnect",
        body: {},
      });
      state.isDisconnected = false;
    },
  };
}

function _createHostControlMethods(
  state: Readonly<MutableHostState>,
): Pick<TestHost, "sync" | "sendNext" | "pull" | "status" | "operations"> {
  return {
    sync: () => {
      return _sendControlRequest({
        state,
        method: "POST",
        path: "/control/sync",
        body: {},
      });
    },
    sendNext: () => {
      return _sendControlRequest({
        state,
        method: "POST",
        path: "/control/send-next",
        body: {},
      });
    },
    pull: () => {
      return _sendControlRequest({
        state,
        method: "POST",
        path: "/control/pull",
        body: {},
      });
    },
    status: () => {
      return _sendControlRequest({
        state,
        method: "GET",
        path: "/control/status",
      });
    },
    operations: () => {
      return _sendControlRequest({
        state,
        method: "GET",
        path: "/control/operations",
      });
    },
  };
}

function _createHostLifecycleMethods(
  state: MutableHostState,
): Pick<TestHost, "kill" | "restart" | "dispose"> {
  const killNow = async () => {
    if (!state.running) {
      return;
    }
    const { child } = state.running;
    state.running = undefined;
    child.kill("SIGKILL");
    await waitForSyncHostExit(child);
  };
  return {
    kill: killNow,
    restart: async (options) => {
      await killNow();
      state.running = await spawnSyncHostProcess({
        config: state.config,
        port: state.boundPort,
        startDisconnected: state.isDisconnected,
        barrier: options?.barrier,
      });
    },
    dispose: async () => {
      if (state.running) {
        const active = state.running;
        state.running = undefined;
        await fetchSyncHostJson({
          url: `${active.url}/control/shutdown`,
          method: "POST",
          tokenHeader: "X-Sync-Control-Token",
          token: state.config.controlToken,
          body: {},
        }).catch(() => {
          active.child.kill("SIGKILL");
        });
        await waitForSyncHostExit(active.child);
      }
      rmSync(state.config.tempDir, { recursive: true, force: true });
    },
  };
}

function _createHostRequestMethods(
  state: Readonly<MutableHostState>,
): Pick<TestHost, "request" | "read" | "asSyncHost"> {
  const sendPageRequest = (op: Read | Operation): Promise<unknown> => {
    return fetchSyncHostJson<unknown>({
      url: `${_requireRunningHost(state).url}/request`,
      method: "POST",
      tokenHeader: "X-Sync-Host-Token",
      token: state.config.pageToken,
      body: op,
    });
  };
  return {
    request: sendPageRequest,
    read: (query) => {
      return sendPageRequest(query) as Promise<readonly SyncRow[]>;
    },
    asSyncHost: () => {
      return {
        request: sendPageRequest,
        observe: () => {
          return () => {};
        },
      };
    },
  };
}

function _createHostPageMethods(
  state: Readonly<MutableHostState>,
): Pick<
  TestHost,
  "buildBrowserConfig" | "installInPage" | "getPendingOutcomes"
> {
  const buildBrowserConfig = (
    tables: readonly string[] = DEFAULT_BOUND_TABLES,
  ): BrowserSyncHostConfig => {
    return {
      url: state.boundUrl,
      pageToken: state.config.pageToken,
      tables: [...tables],
      globalKey: SYNC_TEST_HOST_GLOBAL_KEY,
    };
  };
  return {
    buildBrowserConfig,
    getPendingOutcomes: async () => {
      const payload = await fetchSyncHostJson<unknown>({
        url: `${_requireRunningHost(state).url}/status`,
        method: "GET",
        tokenHeader: "X-Sync-Host-Token",
        token: state.config.pageToken,
      });
      return getSyncPendingOutcomesFromStatusPayload(payload);
    },
    installInPage: async (page, installOptions) => {
      await page.addInitScript(
        installBrowserSyncHost,
        buildBrowserConfig(installOptions?.tables),
      );
    },
  };
}

/**
 * Compiles the local `sync-test-host` binary with `--locked` and returns its
 * path.
 *
 * Call from E2E setup hooks (for example `test.beforeAll`) so specs that spawn
 * `sync-test-host` do not require a manual `cargo build` first.
 */
export function buildSyncTestHostBinary(
  options?: Readonly<BuildSyncTestHostBinaryOptions>,
): string {
  const paths = makeSyncTestHostPathsFromConfig(options);
  const args = makeCargoBuildArgsFromSyncTestHostPaths(paths);
  if (options?.runCargo) {
    options.runCargo({ args, cwd: paths.repoRoot });
  } else {
    execFileSync("cargo", [...args], { cwd: paths.repoRoot, stdio: "inherit" });
  }
  if (!(options?.hasBinary ?? existsSync)(paths.binaryPath)) {
    throw new Error(`Missing sync-test-host binary at ${paths.binaryPath}.`);
  }
  return paths.binaryPath;
}

/**
 * Starts an isolated local loopback `sync-test-host` process backed by its own
 * temporary SQLite file and verified against this worktree's local Supabase.
 *
 * Use it in Playwright E2E and integration tests to exercise offline writes,
 * hard process kills, restarts, and reconnection against local Supabase.
 */
export async function startSyncHost(
  options: Readonly<StartSyncHostOptions>,
): Promise<TestHost> {
  const config = _buildHostProcessConfig(options);
  const isDisconnected = options.startDisconnected ?? false;
  let running: RunningSyncHostProcess;
  try {
    running = await spawnSyncHostProcess({
      config,
      port: 0,
      startDisconnected: isDisconnected,
      barrier: options.barrier,
    });
  } catch (error) {
    rmSync(config.tempDir, { recursive: true, force: true });
    throw error;
  }
  const state: MutableHostState = {
    config,
    boundPort: running.port,
    boundUrl: running.url,
    isDisconnected,
    running,
  };
  return {
    url: state.boundUrl,
    port: state.boundPort,
    pageToken: config.pageToken,
    dbPath: config.dbPath,
    workspaceId: config.workspaceId,
    personId: config.personId,
    ..._createHostConnectionMethods(state),
    ..._createHostControlMethods(state),
    ..._createHostLifecycleMethods(state),
    ..._createHostRequestMethods(state),
    ..._createHostPageMethods(state),
  };
}
