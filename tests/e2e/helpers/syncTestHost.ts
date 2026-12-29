import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type {
  Read,
  SyncOperationOutcome,
  SyncOperationState,
  SyncPendingOutcome,
  SyncRow,
} from "../../../packages/shared/sync/src/bindCrud.ts";
import type { ChildProcess } from "node:child_process";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
const HOST_READY_TIMEOUT_MS = 10_000;
const SHUTDOWN_TIMEOUT_MS = 3_000;
const DEFAULT_POLL_INTERVAL_MS = 500;
const DEFAULT_BOUND_TABLES = ["comments"] as const;

/** Queue and pull counts reported by the local sync core. */
export type SyncHostCoreStatus = {
  waitingCount: number;
  sendingCount: number;
  acceptedCount: number;
  refusedCount: number;
  blockedCount: number;
  changeSeq: number;
  lastPullComplete: boolean;
};

/** Status payload returned by the test host control endpoint. */
export type SyncHostStatusResponse = {
  connected: boolean;
  status: SyncHostCoreStatus;
  pendingOutcomes: readonly SyncPendingOutcome[];
};

/** Persisted operation record reported by the test host control endpoint. */
export type SyncOperationRecord = {
  seq: number;
  operationId: string;
  workspaceId: string;
  state: SyncOperationState;
  outcome: SyncOperationOutcome;
  requestBytes: number[];
  attempts: number;
  lastError: string | null;
  refusalReason: string | null;
};

/** Minimal Playwright Page surface needed to install the browser sync host. */
export type SyncTestHostPageLike = {
  addInitScript: <Arg>(script: (arg: Arg) => void, arg: Arg) => Promise<void>;
};

/** Configuration passed into a browser page for loopback host calls. */
export type BrowserSyncHostConfig = {
  url: string;
  pageToken: string;
  tables: readonly string[];
  globalKey: typeof SYNC_TEST_HOST_GLOBAL_KEY;
};

/** Options for starting a local loopback sync test host process. */
export type StartSyncHostOptions = {
  workspaceId: string;
  personId: string;
  databaseUrl?: string;
  allowedOrigin?: string;
  startDisconnected?: boolean;
  pollIntervalMs?: number;
};

/** Running local sync test host with lifecycle and connectivity controls. */
export type TestHost = {
  readonly url: string;
  readonly port: number;
  readonly pageToken: string;
  readonly dbPath: string;
  readonly workspaceId: string;
  readonly personId: string;
  disconnect: () => Promise<void>;
  reconnect: () => Promise<void>;
  kill: () => Promise<void>;
  restart: () => Promise<void>;
  dispose: () => Promise<void>;
  sync: () => Promise<SyncHostStatusResponse>;
  pull: () => Promise<SyncHostStatusResponse>;
  status: () => Promise<SyncHostStatusResponse>;
  operations: () => Promise<readonly SyncOperationRecord[]>;
  read: (query: Read) => Promise<readonly SyncRow[]>;
  buildBrowserConfig: (tables?: readonly string[]) => BrowserSyncHostConfig;
  installInPage: (
    page: SyncTestHostPageLike,
    options?: { tables?: readonly string[] },
  ) => Promise<void>;
};

type RunningProcess = { child: ChildProcess; port: number; url: string };

type HostProcessConfig = {
  binaryPath: string;
  dbUrl: string;
  tempDir: string;
  dbPath: string;
  workspaceId: string;
  personId: string;
  pageToken: string;
  controlToken: string;
  allowedOrigin: string | undefined;
  pollIntervalMs: number;
};

function _assertLoopbackDbUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  const isPg =
    parsed.protocol === "postgres:" || parsed.protocol === "postgresql:";
  if (!isPg || !LOOPBACK_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `Refusing non-loopback database URL host "${parsed.hostname}".`,
    );
  }
  return rawUrl;
}

function _discoverLocalDatabaseUrl(repoRoot: string): string {
  const envUrl = process.env.SUPABASE_POSTGRES_URL?.trim();
  if (envUrl) {
    return _assertLoopbackDbUrl(envUrl);
  }
  const stdout = execFileSync("supabase", ["status", "-o", "json"], {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const parsed = JSON.parse(stdout) as { DB_URL?: unknown };
  if (typeof parsed.DB_URL !== "string" || parsed.DB_URL.length === 0) {
    throw new Error("Could not read DB_URL from `supabase status -o json`.");
  }
  return _assertLoopbackDbUrl(parsed.DB_URL);
}

function _spawnHost(options: {
  config: Readonly<HostProcessConfig>;
  port: number;
  startDisconnected: boolean;
}): Promise<RunningProcess> {
  const { config, port, startDisconnected } = options;
  const args = [
    "--db-path",
    config.dbPath,
    "--workspace-id",
    config.workspaceId,
    "--person-id",
    config.personId,
    "--port",
    String(port),
    ...(startDisconnected ? ["--start-disconnected"] : []),
  ];
  const child = spawn(config.binaryPath, args, {
    env: {
      ...process.env,
      SYNC_TEST_HOST_DB_URL: config.dbUrl,
      SYNC_TEST_HOST_PAGE_TOKEN: config.pageToken,
      SYNC_TEST_HOST_CONTROL_TOKEN: config.controlToken,
      SYNC_TEST_HOST_POLL_INTERVAL_MS: String(config.pollIntervalMs),
      ...(config.allowedOrigin
        ? { SYNC_TEST_HOST_ALLOWED_ORIGIN: config.allowedOrigin }
        : {}),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  return _awaitReadyLine(child);
}

function _awaitReadyLine(child: ChildProcess): Promise<RunningProcess> {
  return new Promise((resolveReady, rejectReady) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (cb: () => void) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cb();
      }
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(() => {
        rejectReady(new Error(`sync-test-host ready timeout: ${stderr}`));
      });
    }, HOST_READY_TIMEOUT_MS);
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
      const nl = stdout.indexOf("\n");
      if (nl === -1) {
        return;
      }
      const line = stdout.slice(0, nl).trim();
      finish(() => {
        try {
          const ready = JSON.parse(line) as { port: number; url: string };
          resolveReady({ child, port: ready.port, url: ready.url });
        } catch (error) {
          child.kill("SIGKILL");
          rejectReady(new Error(`Invalid ready JSON: ${String(error)}`));
        }
      });
    });
    child.on("error", (err) => {
      finish(() => {
        rejectReady(err);
      });
    });
    child.on("exit", (code, sig) => {
      finish(() => {
        rejectReady(
          new Error(`sync-test-host exited (${String(code)}/${String(sig)}): ${stderr}`),
        );
      });
    });
  });
}

function _waitForExit(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((done) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      done();
    }, SHUTDOWN_TIMEOUT_MS);
    child.once("exit", () => {
      clearTimeout(timer);
      done();
    });
  });
}

async function _fetchJson<T>(options: {
  url: string;
  method: "GET" | "POST";
  tokenHeader: "X-Sync-Host-Token" | "X-Sync-Control-Token";
  token: string;
  body?: unknown;
}): Promise<T> {
  const response = await fetch(options.url, {
    method: options.method,
    headers: {
      [options.tokenHeader]: options.token,
      ...(options.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const text = await response.text();
  const parsed = text.length > 0 ? (JSON.parse(text) as unknown) : undefined;
  if (!response.ok) {
    const errText =
      typeof parsed === "object" &&
      parsed !== null &&
      "error" in parsed &&
      typeof (parsed as { error?: unknown }).error === "string"
        ? (parsed as { error: string }).error
        : `HTTP ${response.status}`;
    throw new Error(`sync-test-host ${options.method} ${options.url}: ${errText}`);
  }
  return parsed as T;
}

/** Installs the loopback `SyncHost` in a browser context via `addInitScript`. */
// oxlint-disable-next-line avandar/function-length -- Serialized verbatim into browser via Playwright addInitScript
function _browserInitScript(config: BrowserSyncHostConfig): void {
  const allowed = new Set(config.tables);
  const listeners = new Set<(seq: number, tables: string[]) => void>();
  let polling = false;
  let lastSeq = 0;
  let controller: AbortController | undefined;
  const headers = { "X-Sync-Host-Token": config.pageToken };
  const sleep = (ms: number) => {
    return new Promise((done) => {
      setTimeout(done, ms);
    });
  };
  const poll = async (): Promise<void> => {
    if (listeners.size === 0) {
      polling = false;
      return;
    }
    controller = new AbortController();
    try {
      const res = await fetch(
        `${config.url}/changes?since=${lastSeq}&waitMs=5000`,
        { headers, signal: controller.signal },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          changeSeq?: number;
          events?: Array<{ seq: number; tables: string[] }>;
        };
        (data.events ?? []).forEach((ev) => {
          lastSeq = Math.max(lastSeq, ev.seq);
          listeners.forEach((fn) => {
            fn(ev.seq, ev.tables);
          });
        });
        if (typeof data.changeSeq === "number") {
          lastSeq = Math.max(lastSeq, data.changeSeq);
        }
      } else {
        await sleep(250);
      }
    } catch {
      if (listeners.size === 0) {
        polling = false;
        return;
      }
      await sleep(250);
    }
    await poll();
  };
  const host = {
    request: async (op: unknown): Promise<unknown> => {
      const res = await fetch(`${config.url}/request`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(op),
      });
      const text = await res.text();
      const parsed = text.length > 0 ? (JSON.parse(text) as unknown) : undefined;
      if (!res.ok) {
        const err =
          typeof parsed === "object" &&
          parsed !== null &&
          "error" in parsed &&
          typeof (parsed as { error?: unknown }).error === "string"
            ? (parsed as { error: string }).error
            : `HTTP ${res.status}`;
        throw new Error(err);
      }
      return parsed;
    },
    observe: (listener: (seq: number, tables: string[]) => void) => {
      listeners.add(listener);
      if (!polling) {
        polling = true;
        void fetch(`${config.url}/status`, { headers })
          .then(async (res) => {
            if (res.ok) {
              const json = (await res.json()) as {
                status?: { changeSeq?: number };
              };
              if (typeof json.status?.changeSeq === "number") {
                lastSeq = json.status.changeSeq;
              }
            }
          })
          .catch(() => {
            return undefined;
          })
          .finally(() => {
            void poll();
          });
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          controller?.abort();
          controller = undefined;
          polling = false;
        }
      };
    },
  };
  (globalThis as Record<string, unknown>)[config.globalKey] = {
    host,
    getHostForTable: (table: string) => {
      return allowed.has(table) ? host : undefined;
    },
  };
}

/**
 * Starts an isolated local loopback `sync-test-host` process backed by its own
 * temporary SQLite file and verified against this worktree's local Supabase.
 *
 * Use it in Playwright E2E and integration tests to exercise offline writes,
 * hard process kills, restarts, and reconnection against local Supabase.
 */
// oxlint-disable-next-line avandar/function-length -- Encapsulates mutable host lifecycle state in one closure
export async function startSyncHost(
  options: Readonly<StartSyncHostOptions>,
): Promise<TestHost> {
  const repoRoot = resolve(
    fileURLToPath(new URL(".", import.meta.url)),
    "../../..",
  );
  const binaryPath = join(
    repoRoot,
    "packages/shared/sync/test-host/target/debug/sync-test-host",
  );
  if (!existsSync(binaryPath)) {
    throw new Error(`Missing sync-test-host binary at ${binaryPath}.`);
  }
  const tempDir = mkdtempSync(join(tmpdir(), "avandar-sync-host-"));
  const config: HostProcessConfig = {
    binaryPath,
    dbUrl: options.databaseUrl
      ? _assertLoopbackDbUrl(options.databaseUrl)
      : _discoverLocalDatabaseUrl(repoRoot),
    tempDir,
    dbPath: join(tempDir, "workspace.sqlite"),
    workspaceId: options.workspaceId,
    personId: options.personId,
    pageToken: randomBytes(32).toString("hex"),
    controlToken: randomBytes(32).toString("hex"),
    allowedOrigin: options.allowedOrigin,
    pollIntervalMs: options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS,
  };
  let isDisconnected = options.startDisconnected ?? false;
  let running: RunningProcess | undefined = await _spawnHost({
    config,
    port: 0,
    startDisconnected: isDisconnected,
  });
  const boundPort = running.port;
  const boundUrl = running.url;
  const requireUp = () => {
    if (!running) {
      throw new Error("sync-test-host is not running.");
    }
    return running;
  };
  const control = <T>(method: "GET" | "POST", path: string, body?: unknown) => {
    return _fetchJson<T>({
      url: `${requireUp().url}${path}`,
      method,
      tokenHeader: "X-Sync-Control-Token",
      token: config.controlToken,
      body,
    });
  };
  const killNow = async () => {
    if (!running) {
      return;
    }
    const { child } = running;
    running = undefined;
    child.kill("SIGKILL");
    await _waitForExit(child);
  };
  const buildBrowserConfig = (
    tables: readonly string[] = DEFAULT_BOUND_TABLES,
  ): BrowserSyncHostConfig => {
    return {
      url: boundUrl,
      pageToken: config.pageToken,
      tables: [...tables],
      globalKey: SYNC_TEST_HOST_GLOBAL_KEY,
    };
  };
  return {
    url: boundUrl,
    port: boundPort,
    pageToken: config.pageToken,
    dbPath: config.dbPath,
    workspaceId: config.workspaceId,
    personId: config.personId,
    disconnect: async () => {
      await control("POST", "/control/disconnect", {});
      isDisconnected = true;
    },
    reconnect: async () => {
      await control("POST", "/control/reconnect", {});
      isDisconnected = false;
    },
    sync: () => {
      return control("POST", "/control/sync", {});
    },
    pull: () => {
      return control("POST", "/control/pull", {});
    },
    status: () => {
      return control("GET", "/control/status");
    },
    operations: () => {
      return control("GET", "/control/operations");
    },
    read: (query) => {
      return _fetchJson<SyncRow[]>({
        url: `${requireUp().url}/request`,
        method: "POST",
        tokenHeader: "X-Sync-Host-Token",
        token: config.pageToken,
        body: query,
      });
    },
    kill: killNow,
    restart: async () => {
      await killNow();
      running = await _spawnHost({
        config,
        port: boundPort,
        startDisconnected: isDisconnected,
      });
    },
    dispose: async () => {
      if (running) {
        const active = running;
        running = undefined;
        await _fetchJson({
          url: `${active.url}/control/shutdown`,
          method: "POST",
          tokenHeader: "X-Sync-Control-Token",
          token: config.controlToken,
          body: {},
        }).catch(() => {
          active.child.kill("SIGKILL");
        });
        await _waitForExit(active.child);
      }
      rmSync(config.tempDir, { recursive: true, force: true });
    },
    buildBrowserConfig,
    installInPage: async (page, installOptions) => {
      await page.addInitScript(
        _browserInitScript,
        buildBrowserConfig(installOptions?.tables),
      );
    },
  };
}
