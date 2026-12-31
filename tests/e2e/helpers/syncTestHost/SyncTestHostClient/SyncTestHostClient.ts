import { execFileSync, spawn } from "node:child_process";
import { SyncTestHostRequestError } from "../SyncTestHostRequestError";
import type {
  RunningSyncHostProcess,
  SyncHostBarrierConfig,
  SyncHostFetchJsonOptions,
  SyncHostProcessConfig,
} from "../syncTestHost.types";
import type { ChildProcess } from "node:child_process";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
const HOST_READY_TIMEOUT_MS = 10_000;
const SHUTDOWN_TIMEOUT_MS = 3_000;

function _parseReadyLine(options: {
  child: ChildProcess;
  line: string;
}): RunningSyncHostProcess {
  try {
    const ready = JSON.parse(options.line) as { port: number; url: string };
    return { child: options.child, port: ready.port, url: ready.url };
  } catch (error) {
    options.child.kill("SIGKILL");
    throw new Error(`Invalid ready JSON: ${String(error)}`);
  }
}

function _createReadyLineReader(options: {
  child: ChildProcess;
  finish: (cb: () => void) => void;
  resolveReady: (ready: RunningSyncHostProcess) => void;
  rejectReady: (error: unknown) => void;
}): (chunk: Buffer) => void {
  let stdout = "";
  return (chunk) => {
    stdout += chunk.toString("utf8");
    const nl = stdout.indexOf("\n");
    if (nl === -1) {
      return;
    }
    const line = stdout.slice(0, nl).trim();
    options.finish(() => {
      try {
        options.resolveReady(_parseReadyLine({ child: options.child, line }));
      } catch (error) {
        options.rejectReady(error);
      }
    });
  };
}

function _buildHostExitError(options: {
  code: number | null;
  sig: NodeJS.Signals | null;
  stderr: string;
}): Error {
  return new Error(
    `sync-test-host exited (${String(options.code)}/${String(options.sig)}): ${options.stderr}`,
  );
}

function _awaitReadyLine(child: ChildProcess): Promise<RunningSyncHostProcess> {
  return new Promise((resolveReady, rejectReady) => {
    let stderr = "";
    let settled = false;
    const onStderr = (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    };
    const onStdout = _createReadyLineReader({
      child,
      finish: (cb) => {
        finish(cb);
      },
      resolveReady,
      rejectReady,
    });
    const onError = (err: Error) => {
      finish(() => {
        rejectReady(err);
      });
    };
    const onExit = (code: number | null, sig: NodeJS.Signals | null) => {
      onError(_buildHostExitError({ code, sig, stderr }));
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
      onError(new Error(`sync-test-host ready timeout: ${stderr}`));
    }, HOST_READY_TIMEOUT_MS);
    child.stderr?.on("data", onStderr);
    child.stdout?.on("data", onStdout);
    child.on("error", onError);
    child.on("exit", onExit);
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

function _buildFetchInit(options: SyncHostFetchJsonOptions): RequestInit {
  return {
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
  };
}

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

function _getLocalDatabaseUrlFromRepo(repoRoot: string): string {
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

function _spawnSyncHostProcess(options: {
  config: Readonly<SyncHostProcessConfig>;
  port: number;
  startDisconnected: boolean;
  barrier?: SyncHostBarrierConfig | undefined;
}): Promise<RunningSyncHostProcess> {
  const { barrier, config, port, startDisconnected } = options;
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
    ...(config.catalogPath ? ["--catalog", config.catalogPath] : []),
  ];
  const child = spawn(config.binaryPath, args, {
    env: {
      ...process.env,
      SYNC_TEST_HOST_BARRIER_POINT: barrier?.point,
      SYNC_TEST_HOST_BARRIER_DIR: barrier?.dir,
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

function _waitForSyncHostExit(child: ChildProcess): Promise<void> {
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

async function _fetchSyncHostJson<T>(
  options: SyncHostFetchJsonOptions,
): Promise<T> {
  const label = `sync-test-host ${options.method} ${options.url}`;
  let response: Response;
  let text: string;
  try {
    response = await fetch(options.url, _buildFetchInit(options));
    text = await response.text();
  } catch (error) {
    throw new SyncTestHostRequestError({
      message: `${label}: transport error`,
      code: "transport_error",
      cause: error,
    });
  }
  const parsed = _parseJsonResponseBody({
    text,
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

/** Starts, stops, and sends requests to the loopback sync test host. */
export const SyncTestHostClient = {
  /** Verifies a Postgres URL points exclusively at a loopback host. */
  assertLoopbackDbUrl: _assertLoopbackDbUrl,

  /** Sends an authenticated JSON request to `sync-test-host`. */
  fetchSyncHostJson: _fetchSyncHostJson,

  /** Reads and validates the local Supabase Postgres URL for this worktree. */
  getLocalDatabaseUrlFromRepo: _getLocalDatabaseUrlFromRepo,

  /** Spawns `sync-test-host` and resolves once it prints its ready line. */
  spawnSyncHostProcess: _spawnSyncHostProcess,

  /** Waits for a `sync-test-host` child process to exit, killing on timeout. */
  waitForSyncHostExit: _waitForSyncHostExit,
};
