/**
 * Stateful in-memory authorized metadata and RPC state backed by separate
 * synthetic saved locations for cancellation reconciliation tests. Exposes
 * only read, list, wake, and cancel over the fenced transport seam.
 */
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  DATASET_A_ID,
  JOB_1_ID,
  makeRunningRow,
  SAVED_LOCATIONS,
} from "./useBackgroundJob.testHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  BackgroundJobExecuteRequest,
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts";

const FUTURE_MS = 9_999_999_999_000;

/** Creator who lost dataset visibility while keeping workspace membership. */
export const CREATOR_NO_DATASET_ID = "11111111-1111-4111-8111-111111111101";
/** Non-creator workspace member with dataset visibility and editor role. */
export const DATASET_EDITOR_ID = "11111111-1111-4111-8111-111111111102";
/** Non-creator workspace member with dataset visibility and viewer role. */
export const DATASET_VIEWER_ID = "11111111-1111-4111-8111-111111111103";
/** Job creator whose workspace membership can be revoked mid-run. */
export const REMOVED_CREATOR_ID = "11111111-1111-4111-8111-111111111104";
/** Distinct signed-in account for cross-account callback fencing tests. */
export const ACCOUNT_B_ID = "55555555-5555-4555-8555-555555555502";

/** Saved found-location record kept separate from background job rows. */
export type SyntheticLocation = Readonly<{ id: string; addressKey: string }>;

/** Optional per-call interceptor for `byId` reads in cancel tests. */
export type ByIdInterceptor = (options: {
  jobId: BackgroundJob.Id;
  userId: string;
  signal: AbortSignal | undefined;
  defaultRead: () => JobReply;
}) => Promise<JobReply> | JobReply | undefined;

/** Optional per-call interceptor for `cancel` RPC calls in cancel tests. */
export type CancelInterceptor = (options: {
  jobId: BackgroundJob.Id;
  userId: string;
  signal: AbortSignal | undefined;
  defaultCancel: () => JobReply;
}) => Promise<JobReply> | JobReply | undefined;

/** Mutable stateful backend fixture backing cancellation integration tests. */
export type CancelFixtureState = {
  userId: string | undefined;
  mainGen: number;
  online: boolean;
  abortRejects: boolean;
  rows: Map<string, BackgroundJob.T<"DBRead">>;
  claims: Set<string>;
  payloads: Set<string>;
  savedLocations: SyntheticLocation[];
  locationWrites: Array<Readonly<{ op: string; id: string }>>;
  members: Set<string>;
  datasetSelectors: Set<string>;
  datasetEditors: Set<string>;
  cancelCalls: Array<Readonly<{ p_job_id: string }>>;
  executedOps: Array<JobOp["kind"]>;
  byIdSignals: AbortSignal[];
  onById: ByIdInterceptor | undefined;
  onCancel: CancelInterceptor | undefined;
};

function _raceAbort<T>(options: {
  value: Promise<T> | T;
  signal: AbortSignal | undefined;
}): Promise<T> {
  const { value, signal } = options;
  if (signal === undefined) {
    return Promise.resolve(value);
  }
  if (signal.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(value).then(
      (settled) => {
        signal.removeEventListener("abort", onAbort);
        resolve(settled);
      },
      (reason: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(reason);
      },
    );
  });
}

function _defaultRead(options: {
  state: CancelFixtureState;
  jobId: BackgroundJob.Id;
  userId: string;
}): JobReply {
  const { state, jobId, userId } = options;
  const row = state.rows.get(jobId.toLowerCase());
  const canSee =
    row !== undefined &&
    state.members.has(userId) &&
    (row.created_by === userId ||
      (row.dataset_id !== null && state.datasetSelectors.has(userId)));
  return canSee
    ? { kind: "rows", rows: [{ ...row }] }
    : { kind: "rows", rows: [] };
}

function _defaultCancel(options: {
  state: CancelFixtureState;
  jobId: BackgroundJob.Id;
  userId: string;
}): JobReply {
  const { state, jobId, userId } = options;
  const key = jobId.toLowerCase();
  const row = state.rows.get(key);
  const allowed =
    row !== undefined &&
    state.members.has(userId) &&
    (row.created_by === userId ||
      (row.dataset_id !== null &&
        state.datasetSelectors.has(userId) &&
        state.datasetEditors.has(userId)));
  if (!allowed) {
    return {
      kind: "failure",
      reason: "cancel_not_allowed",
      status: 403,
      data: null,
    };
  }
  if (row.status === "queued" || row.status === "running") {
    state.rows.set(key, {
      ...row,
      status: "cancelled",
      finished_at: new Date(Date.now()).toISOString(),
    });
    state.claims.delete(key);
    state.payloads.delete(key);
  }
  return { kind: "rpcAccepted", data: null };
}

function _dispatchOp(options: {
  state: CancelFixtureState;
  req: Readonly<BackgroundJobExecuteRequest>;
  signal: AbortSignal | undefined;
}): Promise<JobReply> | JobReply {
  const { state, req, signal } = options;
  const { userId } = req.owner;
  state.executedOps.push(req.op.kind);
  if (req.op.kind === "byId") {
    const jobId = req.op.jobId as BackgroundJob.Id;
    if (signal) {
      state.byIdSignals.push(signal);
    }
    const defaultRead = () => {
      return _defaultRead({ state, jobId, userId });
    };
    return (
      state.onById?.({ jobId, userId, signal, defaultRead }) ?? defaultRead()
    );
  }
  if (req.op.kind === "unfinished") {
    const rows = Array.from(state.rows.values()).filter((row) => {
      const isActive = row.status === "queued" || row.status === "running";
      return state.members.has(userId) && row.created_by === userId && isActive;
    });
    return { kind: "rows", rows };
  }
  if (req.op.kind === "wake") {
    return { kind: "accepted", status: 204, data: null };
  }
  const jobId = req.op.jobId as BackgroundJob.Id;
  state.cancelCalls.push({ p_job_id: jobId });
  const defaultCancel = () => {
    return _defaultCancel({ state, jobId, userId });
  };
  return (
    state.onCancel?.({ jobId, userId, signal, defaultCancel }) ??
    defaultCancel()
  );
}

/** Allocates stateful in-memory job rows, claims, payloads, and locations. */
export function createCancelFixtureState(options?: {
  initialRow?: BackgroundJob.T<"DBRead">;
  abortRejects?: boolean;
}): CancelFixtureState {
  const row =
    options?.initialRow ??
    makeRunningRow({
      id: JOB_1_ID,
      created_by: CREATOR_NO_DATASET_ID,
      dataset_id: DATASET_A_ID,
      progress_current: 4,
      progress_total: 10,
    });
  const key = row.id.toLowerCase();
  return {
    userId: undefined,
    mainGen: 1,
    online: true,
    abortRejects: options?.abortRejects ?? true,
    rows: new Map([[key, { ...row }]]),
    claims: new Set([key]),
    payloads: new Set([key]),
    savedLocations: SAVED_LOCATIONS.map((item) => {
      return { ...item };
    }),
    locationWrites: [],
    members: new Set([
      CREATOR_NO_DATASET_ID,
      DATASET_EDITOR_ID,
      DATASET_VIEWER_ID,
      REMOVED_CREATOR_ID,
    ]),
    datasetSelectors: new Set([DATASET_EDITOR_ID, DATASET_VIEWER_ID]),
    datasetEditors: new Set([DATASET_EDITOR_ID]),
    cancelCalls: [],
    executedOps: [],
    byIdSignals: [],
    onById: undefined,
    onCancel: undefined,
  };
}

/** Wires `JobSession` and `JobTransport` to the stateful in-memory fixture. */
export function configureCancelTransport(state: CancelFixtureState): void {
  const yes = () => {
    return true;
  };
  const shared = {
    isOnline: () => {
      return state.online;
    },
    isDesktop: yes,
    isDesktopHost: yes,
    isIpcBridgeAvailable: yes,
    waitForPlatform: async () => {
      return "desktop" as const;
    },
  };
  JobSession.__configureForTests({
    ...shared,
    now: Date.now,
    eventTarget: new EventTarget(),
    callDesktopSession: async () => {
      if (!state.userId) {
        return { kind: "signedOut" as const };
      }
      return {
        kind: "session" as const,
        owner: { userId: state.userId, generation: state.mainGen },
        mode: state.online ? ("online" as const) : ("offline-cached" as const),
        expiresAt: FUTURE_MS,
      };
    },
  });
  JobTransport.__configureForTests({
    ...shared,
    desktopIpcTimeoutMs: 600_000,
    callIpcExecute: async (req, signal) => {
      const value = _dispatchOp({ state, req, signal });
      return state.abortRejects
        ? await _raceAbort({ value, signal })
        : await value;
    },
  });
}
