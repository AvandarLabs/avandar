/**
 * Shared test constants, synthetic row fixtures, desktop harness dispatch
 * helpers, deferred promises, and timer utilities for
 * `BackgroundJobsReattacher` tests.
 */
import { focusManager, onlineManager } from "@tanstack/react-query";
import { vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act } from "@/test-utils";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  BackgroundJobExecuteRequest,
  DesktopSession,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts";

const FUTURE_MS = 9_999_999_999_000;

/** Primary synthetic user UUID for shell reattachment tests. */
export const USER_A_ID = "11111111-1111-4111-8111-111111111111";
/** Secondary synthetic user UUID for account-switch isolation tests. */
export const USER_B_ID = "55555555-5555-4555-8555-555555555555";
/** First synthetic background job UUID. */
export const FIRST_JOB_ID =
  "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
/** Second synthetic background job UUID. */
export const SECOND_JOB_ID =
  "66666666-6666-4666-8666-666666666666" as BackgroundJob.Id;
/** Third synthetic background job UUID for retired/disappeared list tests. */
export const THIRD_JOB_ID =
  "88888888-8888-4888-8888-888888888888" as BackgroundJob.Id;
/** Viewer-only synthetic background job UUID created by another user. */
export const VIEWER_JOB_ID =
  "77777777-7777-4777-8777-777777777777" as BackgroundJob.Id;

/** Handler invoked for each `unfinished` list call during tests. */
export type UnfinishedHandler = (options: {
  userId: string;
  signal: AbortSignal | undefined;
}) => Promise<JobReply> | JobReply;

/** Handler invoked for each `byId` detail call during tests. */
export type ByIdHandler = (options: {
  jobId: BackgroundJob.Id;
  userId: string;
  signal: AbortSignal | undefined;
}) => Promise<JobReply> | JobReply;

/** Handler invoked for each `cancel` RPC call during tests. */
export type CancelHandler = (options: {
  jobId: BackgroundJob.Id;
  userId: string;
  signal: AbortSignal | undefined;
}) => Promise<JobReply> | JobReply;

/** Handler invoked for each `wake` call during tests. */
export type WakeHandler = (options: {
  userId: string;
  signal: AbortSignal | undefined;
}) => Promise<JobReply> | JobReply;

/** Mutable harness state controlling session and IPC transport replies. */
export type ReattacherHarnessState = {
  userId: string | undefined;
  mainGen: number;
  online: boolean;
  ipcAvailable: boolean;
  sessionMode: "online" | "offline-cached";
  sessionResultOverride: (() => DesktopSession) | undefined;
  unfinishedHandler: UnfinishedHandler;
  byIdHandler: ByIdHandler;
  cancelHandler: CancelHandler;
  wakeHandler: WakeHandler;
};

/** Options for creating an isolated `BackgroundJobsReattacher` test context. */
export type CreateReattacherContextOptions = Readonly<{
  strict?: boolean;
  initialUnfinished?: UnfinishedHandler;
  initialById?: ByIdHandler;
  initialCancel?: CancelHandler;
  initialWake?: WakeHandler;
  ipcAvailable?: boolean;
}>;

/** Call counts recorded per background job operation during a test. */
export type ReattacherCallCounts = {
  unfinished: number;
  byId: Map<string, number>;
  cancel: number;
  wake: number;
};

/** Captured `AbortSignal` instances per operation during a test. */
export type ReattacherCallSignals = {
  unfinished: AbortSignal[];
  byId: AbortSignal[];
};

/** Resets every singleton store, session, transport, and query manager. */
export function resetReattacherSingletons(): void {
  WatchedBackgroundJobsStore.__resetForTests();
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
  JobProgressStore.getAllJobs().forEach(({ id }) => {
    JobProgressStore.finishJob(id);
  });
  focusManager.setFocused(true);
  onlineManager.setOnline(true);
}

/** Builds a valid `background_jobs` DB row fixture with overrides. */
export function makeRow(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T<"DBRead"> {
  return createBackgroundJobFixture({
    id: FIRST_JOB_ID,
    created_by: USER_A_ID,
    status: "running",
    heartbeat_at: new Date(Date.now()).toISOString(),
    progress_current: 2,
    progress_total: 10,
    ...overrides,
  });
}

/** Creates a manually resolvable deferred promise for async race tests. */
export function makeDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Advances fake timers inside `act` and flushes queued microtasks. */
export async function advanceTimers(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** Races `promiseOrValue` against `signal` rejection when `signal` aborts. */
export function raceWithAbort<T>(options: {
  promiseOrValue: Promise<T> | T;
  signal: AbortSignal | undefined;
}): Promise<T> {
  const { promiseOrValue, signal } = options;
  if (signal === undefined) {
    return Promise.resolve(promiseOrValue);
  }
  if (signal.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(promiseOrValue).then(
      (resolved) => {
        signal.removeEventListener("abort", onAbort);
        resolve(resolved);
      },
      (reason: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(reason);
      },
    );
  });
}

/** Builds mutable default harness state from test context options. */
export function buildHarnessState(
  options?: CreateReattacherContextOptions,
): ReattacherHarnessState {
  return {
    userId: undefined,
    mainGen: 1,
    online: true,
    ipcAvailable: options?.ipcAvailable ?? true,
    sessionMode: "online",
    sessionResultOverride: undefined,
    unfinishedHandler:
      options?.initialUnfinished ??
      (() => {
        return { kind: "rows", rows: [] };
      }),
    byIdHandler:
      options?.initialById ??
      (({ jobId, userId }) => {
        return {
          kind: "rows",
          rows: [makeRow({ id: jobId, created_by: userId })],
        };
      }),
    cancelHandler:
      options?.initialCancel ??
      (() => {
        return { kind: "rpcAccepted", data: null };
      }),
    wakeHandler:
      options?.initialWake ??
      (() => {
        return { kind: "accepted", status: 204, data: null };
      }),
  };
}

/** Produces the simulated desktop session reply for `state`. */
export function readDesktopSessionFromState(
  state: ReattacherHarnessState,
): DesktopSession {
  if (state.sessionResultOverride !== undefined) {
    return state.sessionResultOverride();
  }
  if (!state.ipcAvailable) {
    throw new Error("IPC bridge unavailable");
  }
  if (!state.userId) {
    return { kind: "signedOut" };
  }
  return {
    kind: "session",
    owner: { userId: state.userId, generation: state.mainGen },
    mode: state.sessionMode,
    expiresAt: FUTURE_MS,
  };
}

type DispatchRequestOptions = {
  req: Readonly<BackgroundJobExecuteRequest>;
  signal: AbortSignal | undefined;
  state: ReattacherHarnessState;
  counts: ReattacherCallCounts;
  signals: ReattacherCallSignals;
};

/** Dispatches one desktop IPC job execute request to the active test stubs. */
export function dispatchIpcJobRequest(
  options: DispatchRequestOptions,
): Promise<JobReply> | JobReply {
  const { req, signal, state, counts, signals } = options;
  const { userId } = req.owner;
  if (req.op.kind === "unfinished") {
    counts.unfinished += 1;
    if (signal) {
      signals.unfinished.push(signal);
    }
    return state.unfinishedHandler({ userId, signal });
  }
  if (req.op.kind === "byId") {
    const key = req.op.jobId.toLowerCase();
    counts.byId.set(key, (counts.byId.get(key) ?? 0) + 1);
    if (signal) {
      signals.byId.push(signal);
    }
    return state.byIdHandler({
      jobId: req.op.jobId as BackgroundJob.Id,
      userId,
      signal,
    });
  }
  if (req.op.kind === "cancel") {
    counts.cancel += 1;
    return state.cancelHandler({
      jobId: req.op.jobId as BackgroundJob.Id,
      userId,
      signal,
    });
  }
  counts.wake += 1;
  return state.wakeHandler({ userId, signal });
}
