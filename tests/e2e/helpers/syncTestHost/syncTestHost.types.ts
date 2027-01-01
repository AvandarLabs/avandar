import type { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient";
import type {
  Operation,
  Read,
  SyncHost,
  SyncOperationOutcome,
  SyncOperationState,
  SyncPendingOutcome,
  SyncRow,
} from "../../../../packages/shared/sync/src/bindCrud/bindCrud";
import type { ChildProcess } from "node:child_process";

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
  /** Null for an edit of the account. */
  workspaceId: string | null;
  state: SyncOperationState;
  outcome: SyncOperationOutcome;
  requestBytes: number[];
  attempts: number;
  lastError: string | null;
  refusalReason: string | null;
};

/** Minimal Playwright Page surface needed to install the browser sync host. */
export type SyncTestHostPageLike = {
  addInitScript: (
    script: (config: BrowserSyncHostConfig) => void,
    config: BrowserSyncHostConfig,
  ) => Promise<unknown>;
};

/** Minimal Playwright Request surface read by `installOfflineSupabaseGate`. */
export type OfflineGateRequestLike = {
  method: () => string;
  url: () => string;
  postData: () => string | null;
};

/** Minimal Playwright Route surface needed by `installOfflineSupabaseGate`. */
export type OfflineGateRouteLike = {
  request: () => OfflineGateRequestLike;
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
  ) => Promise<unknown>;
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

/** A process barrier that pauses sync at a persistent transition. */
export type SyncHostBarrierConfig = {
  point: "after_local_commit" | "after_dispatch" | "after_server_commit";
  dir: string;
};

/** Options for starting a local loopback sync test host process. */
export type StartSyncHostOptions = {
  workspaceId: string;
  personId: string;
  databaseUrl?: string;
  allowedOrigin?: string;
  startDisconnected?: boolean;
  pollIntervalMs?: number;
  /** Serves every synced table instead of only the three comment tables. */
  hasGeneratedCatalog?: boolean;
  barrier?: SyncHostBarrierConfig;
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
  disconnectAfterApply: () => Promise<void>;
  reconnect: () => Promise<void>;
  kill: () => Promise<void>;
  restart: (options?: { barrier?: SyncHostBarrierConfig }) => Promise<void>;
  dispose: () => Promise<void>;
  sync: () => Promise<SyncHostStatusResponse>;
  sendNext: () => Promise<SyncHostStatusResponse>;
  pull: () => Promise<SyncHostStatusResponse>;
  status: () => Promise<SyncHostStatusResponse>;
  getPendingOutcomes: () => Promise<readonly SyncPendingOutcome[]>;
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

/** Live child process handle and bound loopback address for `syncTestHost`. */
export type RunningSyncHostProcess = {
  child: ChildProcess;
  port: number;
  url: string;
};

/** Resolved spawn configuration shared between `syncTestHost` helpers. */
export type SyncHostProcessConfig = {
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
  catalogPath: string | undefined;
};

/** HTTP JSON request parameters sent to a running `sync-test-host` process. */
export type SyncHostFetchJsonOptions = {
  url: string;
  method: "GET" | "POST";
  tokenHeader: "X-Sync-Host-Token" | "X-Sync-Control-Token";
  token: string;
  body?: unknown;
};
