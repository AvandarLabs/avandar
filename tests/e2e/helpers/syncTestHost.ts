import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type {
  Operation,
  Read,
  SyncHost,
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

/** Minimal Playwright Route surface needed by `installOfflineSupabaseGate`. */
export type OfflineGateRouteLike = {
  request: () => { method: () => string; url: () => string };
  fetch: () => Promise<{
    status: () => number;
    headers: () => Record<string, string>;
    body: () => Promise<Buffer>;
  }>;
  fulfill: (options: {
    status: number;
    headers: Record<string, string>;
    body: Buffer;
  }) => Promise<void>;
  abort: (errorCode?: string) => Promise<void>;
};

/** Minimal Playwright context surface for `installOfflineSupabaseGate`. */
export type OfflineGateContextLike = {
  route: (
    url: string,
    handler: (route: OfflineGateRouteLike) => Promise<void>,
  ) => Promise<void>;
};

/** Handle controlling an installed offline Supabase request gate. */
export type OfflineSupabaseGate = {
  block: () => void;
  unblock: () => void;
  escapedComments: readonly string[];
  escapedActivity: readonly string[];
};

/** Configuration passed into a browser page for loopback host calls. */
export type BrowserSyncHostConfig = {
  url: string;
  pageToken: string;
  tables: readonly string[];
  globalKey: typeof SYNC_TEST_HOST_GLOBAL_KEY;
};

/** Options for constructing a structured `SyncTestHostRequestError`. */
export type SyncTestHostRequestErrorOptions = {
  message: string;
  code: string;
  status?: number;
  operationId?: string;
  cause?: unknown;
};

/** Structured error thrown by `sync-test-host` HTTP requests. */
export class SyncTestHostRequestError extends Error {
  readonly code: string;
  readonly status: number | undefined;
  readonly operationId: string | undefined;

  constructor(options: Readonly<SyncTestHostRequestErrorOptions>) {
    super(options.message, { cause: options.cause });
    this.name = "SyncTestHostRequestError";
    this.code = options.code;
    this.status = options.status;
    this.operationId = options.operationId;
  }
}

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
  request: (op: Read | Operation) => Promise<unknown>;
  read: (query: Read) => Promise<readonly SyncRow[]>;
  asSyncHost: () => SyncHost;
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
  const normalizedHost = parsed.hostname.toLowerCase();
  if (!isPg || !LOOPBACK_HOSTS.has(normalizedHost)) {
    throw new Error(
      `Refusing non-loopback database URL host "${parsed.hostname}".`,
    );
  }
  const disallowedParam = [...parsed.searchParams.keys()].find((key) => {
    const normalizedKey = key.toLowerCase();
    return normalizedKey === "host" || normalizedKey === "hostaddr";
  });
  if (disallowedParam !== undefined) {
    throw new Error(
      `Refusing database URL query parameter "${disallowedParam}".`,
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

function _parseReadyLine(options: {
  child: ChildProcess;
  line: string;
}): RunningProcess {
  try {
    const ready = JSON.parse(options.line) as { port: number; url: string };
    return { child: options.child, port: ready.port, url: ready.url };
  } catch (error) {
    options.child.kill("SIGKILL");
    throw new Error(`Invalid ready JSON: ${String(error)}`);
  }
}

function _awaitReadyLine(child: ChildProcess): Promise<RunningProcess> {
  return new Promise((resolveReady, rejectReady) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    const onStderr = (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    };
    const onStdout = (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
      const nl = stdout.indexOf("\n");
      if (nl === -1) {
        return;
      }
      const line = stdout.slice(0, nl).trim();
      finish(() => {
        try {
          resolveReady(_parseReadyLine({ child, line }));
        } catch (error) {
          rejectReady(error);
        }
      });
    };
    const onError = (err: Error) => {
      finish(() => {
        rejectReady(err);
      });
    };
    const onExit = (code: number | null, sig: NodeJS.Signals | null) => {
      finish(() => {
        rejectReady(
          new Error(
            `sync-test-host exited (${String(code)}/${String(sig)}): ${stderr}`,
          ),
        );
      });
    };
    const finish = (cb: () => void) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        child.stdout?.off("data", onStdout);
        child.stderr?.off("data", onStderr);
        child.off("error", onError);
        child.off("exit", onExit);
        cb();
      }
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(() => {
        rejectReady(new Error(`sync-test-host ready timeout: ${stderr}`));
      });
    }, HOST_READY_TIMEOUT_MS);
    child.stderr?.on("data", onStderr);
    child.stdout?.on("data", onStdout);
    child.on("error", onError);
    child.on("exit", onExit);
  });
}

function _waitForExit(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((done) => {
    let finished = false;
    let killTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (!finished) {
        finished = true;
        clearTimeout(graceTimer);
        clearTimeout(killTimer);
        child.off("exit", finish);
        done();
      }
    };
    const graceTimer = setTimeout(() => {
      child.kill("SIGKILL");
      if (child.exitCode !== null || child.signalCode !== null) {
        finish();
        return;
      }
      killTimer = setTimeout(finish, SHUTDOWN_TIMEOUT_MS);
    }, SHUTDOWN_TIMEOUT_MS);
    child.once("exit", finish);
  });
}

function _extractHostErrorDetails(options: {
  parsed: unknown;
  status: number;
}): { code: string; message: string; operationId: string | undefined } {
  const { parsed, status } = options;
  const record =
    typeof parsed === "object" && parsed !== null
      ? (parsed as {
          code?: unknown;
          error?: unknown;
          operationId?: unknown;
        })
      : undefined;
  return {
    code:
      typeof record?.code === "string" && record.code.length > 0
        ? record.code
        : "host_protocol_error",
    message:
      typeof record?.error === "string" && record.error.length > 0
        ? record.error
        : `HTTP ${status}`,
    operationId:
      typeof record?.operationId === "string" ? record.operationId : undefined,
  };
}

function _parseJsonResponseBody(options: {
  text: string;
  label: string;
  status: number;
}): unknown {
  if (options.text.length === 0) {
    return undefined;
  }
  try {
    return JSON.parse(options.text) as unknown;
  } catch (error) {
    throw new SyncTestHostRequestError({
      message: `${options.label}: invalid JSON response (HTTP ${options.status})`,
      code: "host_protocol_error",
      status: options.status,
      cause: error,
    });
  }
}

async function _fetchJson<T>(options: {
  url: string;
  method: "GET" | "POST";
  tokenHeader: "X-Sync-Host-Token" | "X-Sync-Control-Token";
  token: string;
  body?: unknown;
}): Promise<T> {
  const label = `sync-test-host ${options.method} ${options.url}`;
  let response: Response;
  try {
    response = await fetch(options.url, {
      method: options.method,
      headers: {
        [options.tokenHeader]: options.token,
        ...(options.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
      },
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });
  } catch (error) {
    throw new SyncTestHostRequestError({
      message: `${label}: transport error`,
      code: "transport_error",
      cause: error,
    });
  }
  const parsed = _parseJsonResponseBody({
    text: await response.text(),
    label,
    status: response.status,
  });
  if (!response.ok) {
    const details = _extractHostErrorDetails({
      parsed,
      status: response.status,
    });
    throw new SyncTestHostRequestError({
      message: `${label}: ${details.message}`,
      code: details.code,
      status: response.status,
      operationId: details.operationId,
    });
  }
  return parsed as T;
}

/** Installs the loopback `SyncHost` in a browser context via `addInitScript`. */
// oxlint-disable-next-line avandar/function-length -- Serialized verbatim into browser via Playwright addInitScript
function _browserInitScript(config: BrowserSyncHostConfig): void {
  const allowed = new Set(config.tables);
  const listeners = new Set<(seq: number, tables: string[]) => void>();
  let pollGeneration = 0;
  let lastSeq = 0;
  let controller: AbortController | undefined;
  const headers = { "X-Sync-Host-Token": config.pageToken };
  const sleep = (ms: number) => {
    return new Promise((done) => {
      setTimeout(done, ms);
    });
  };
  const makeRequestError = (options: {
    message: string;
    code: string;
    status?: number;
    operationId?: string;
    cause?: unknown;
  }): Error => {
    const err = new Error(options.message, {
      cause: options.cause,
    }) as Error & {
      code: string;
      status: number | undefined;
      operationId: string | undefined;
    };
    err.code = options.code;
    err.status = options.status;
    err.operationId = options.operationId;
    return err;
  };
  const poll = async (generation: number): Promise<void> => {
    if (generation !== pollGeneration || listeners.size === 0) {
      return;
    }
    controller = new AbortController();
    try {
      const res = await fetch(
        `${config.url}/changes?since=${lastSeq}&waitMs=5000`,
        { headers, signal: controller.signal },
      );
      if (generation !== pollGeneration || listeners.size === 0) {
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as {
          changeSeq?: number;
          events?: Array<{ seq: number; tables: string[] }>;
        };
        if (generation !== pollGeneration || listeners.size === 0) {
          return;
        }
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
      if (generation !== pollGeneration || listeners.size === 0) {
        return;
      }
      await sleep(250);
    }
    await poll(generation);
  };
  const host = {
    request: async (op: unknown): Promise<unknown> => {
      let res: Response;
      try {
        res = await fetch(`${config.url}/request`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(op),
        });
      } catch (error) {
        throw makeRequestError({
          message: "Sync host request failed due to transport error.",
          code: "transport_error",
          cause: error,
        });
      }
      const text = await res.text();
      let parsed: unknown;
      if (text.length > 0) {
        try {
          parsed = JSON.parse(text) as unknown;
        } catch (error) {
          throw makeRequestError({
            message: `Sync host returned invalid JSON (HTTP ${res.status}).`,
            code: "host_protocol_error",
            status: res.status,
            cause: error,
          });
        }
      }
      if (!res.ok) {
        const record =
          typeof parsed === "object" && parsed !== null
            ? (parsed as {
                code?: unknown;
                error?: unknown;
                operationId?: unknown;
              })
            : undefined;
        const code =
          typeof record?.code === "string" && record.code.length > 0
            ? record.code
            : "host_protocol_error";
        const message =
          typeof record?.error === "string" && record.error.length > 0
            ? record.error
            : `HTTP ${res.status}`;
        const operationId =
          typeof record?.operationId === "string"
            ? record.operationId
            : undefined;
        throw makeRequestError({
          message,
          code,
          status: res.status,
          operationId,
        });
      }
      return parsed;
    },
    observe: (listener: (seq: number, tables: string[]) => void) => {
      const wasEmpty = listeners.size === 0;
      listeners.add(listener);
      if (wasEmpty) {
        pollGeneration += 1;
        const generation = pollGeneration;
        controller = new AbortController();
        void fetch(`${config.url}/status`, {
          headers,
          signal: controller.signal,
        })
          .then(async (res) => {
            if (generation !== pollGeneration || !res.ok) {
              return;
            }
            const json = (await res.json()) as {
              status?: { changeSeq?: number };
            };
            if (
              generation === pollGeneration &&
              typeof json.status?.changeSeq === "number"
            ) {
              lastSeq = json.status.changeSeq;
            }
          })
          .catch(() => {
            return undefined;
          })
          .finally(() => {
            if (generation === pollGeneration && listeners.size > 0) {
              void poll(generation);
            }
          });
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          pollGeneration += 1;
          controller?.abort();
          controller = undefined;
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
  let config: HostProcessConfig;
  let isDisconnected = options.startDisconnected ?? false;
  let running: RunningProcess | undefined;
  try {
    config = {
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
    running = await _spawnHost({
      config,
      port: 0,
      startDisconnected: isDisconnected,
    });
  } catch (error) {
    rmSync(tempDir, { recursive: true, force: true });
    throw error;
  }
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
  const sendPageRequest = (op: Read | Operation): Promise<unknown> => {
    return _fetchJson<unknown>({
      url: `${requireUp().url}/request`,
      method: "POST",
      tokenHeader: "X-Sync-Host-Token",
      token: config.pageToken,
      body: op,
    });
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

type CachedGateResponse = {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
};

const STRIPPED_GATE_HEADERS = new Set([
  "content-encoding",
  "content-length",
  "transfer-encoding",
]);

function _classifySupabasePath(pathname: string): "comment" | "activity" | "meta" {
  if (
    pathname.includes("/comments") ||
    pathname.includes("/comment_reactions")
  ) {
    return "comment";
  }
  const isActivity =
    pathname.includes("/activity_events") ||
    pathname.includes("/rpc/rpc_activity_events__get_case_page");
  return isActivity ? "activity" : "meta";
}

function _sanitizeGateHeaders(
  headers: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.entries(headers).reduce<Record<string, string>>(
    (acc, [key, value]) => {
      if (!STRIPPED_GATE_HEADERS.has(key.toLowerCase())) {
        acc[key] = value;
      }
      return acc;
    },
    {},
  );
}

async function _handleBlockedGateRoute(options: {
  route: OfflineGateRouteLike;
  startupCache: ReadonlyMap<string, CachedGateResponse>;
  escapedComments: string[];
  escapedActivity: string[];
}): Promise<void> {
  const req = options.route.request();
  const method = req.method().toUpperCase();
  const pathname = new URL(req.url()).pathname;
  const kind = _classifySupabasePath(pathname);
  if (kind === "comment") {
    options.escapedComments.push(`${method} ${pathname}`);
    await options.route.abort("internetdisconnected");
    return;
  }
  if (kind === "activity") {
    options.escapedActivity.push(`${method} ${pathname}`);
    await options.route.abort("internetdisconnected");
    return;
  }
  const isRead = method === "GET" || method === "HEAD";
  const cached = isRead
    ? options.startupCache.get(`${method} ${req.url()}`)
    : undefined;
  await (cached
    ? options.route.fulfill(cached)
    : options.route.abort("internetdisconnected"));
}

async function _handleOnlineGateRoute(options: {
  route: OfflineGateRouteLike;
  startupCache: Map<string, CachedGateResponse>;
}): Promise<void> {
  const req = options.route.request();
  const method = req.method().toUpperCase();
  const pathname = new URL(req.url()).pathname;
  const response = await options.route.fetch();
  const fulfilled: CachedGateResponse = {
    status: response.status(),
    headers: _sanitizeGateHeaders(response.headers()),
    body: await response.body(),
  };
  const isRead = method === "GET" || method === "HEAD";
  if (isRead && _classifySupabasePath(pathname) === "meta") {
    options.startupCache.set(`${method} ${req.url()}`, fulfilled);
  }
  await options.route.fulfill(fulfilled);
}

/**
 * Captures read-only route metadata while online, then blocks upstream Supabase
 * while offline so a restarted page opens without reaching Supabase while the
 * loopback sync host stays reachable.
 */
export async function installOfflineSupabaseGate(options: {
  context: OfflineGateContextLike;
  supabaseOrigin: string;
}): Promise<OfflineSupabaseGate> {
  const startupCache = new Map<string, CachedGateResponse>();
  const escapedComments: string[] = [];
  const escapedActivity: string[] = [];
  let isBlocked = false;

  await options.context.route(`${options.supabaseOrigin}/**`, async (route) => {
    if (isBlocked) {
      await _handleBlockedGateRoute({
        route,
        startupCache,
        escapedComments,
        escapedActivity,
      });
      return;
    }
    await _handleOnlineGateRoute({ route, startupCache });
  });

  return {
    block: () => {
      isBlocked = true;
    },
    unblock: () => {
      isBlocked = false;
    },
    escapedComments,
    escapedActivity,
  };
}
