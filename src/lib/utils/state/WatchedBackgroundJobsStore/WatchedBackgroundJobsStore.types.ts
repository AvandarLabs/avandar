/**
 * Public snapshot, lease, and read-result types along with internal runtime
 * state and store-builder shapes for `WatchedBackgroundJobsStore`.
 */
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";

/**
 * Fenced lease identifying one read or wake operation on a watched background
 * job by scope, session revision, remote ID, ownership incarnation, observer,
 * and read sequence.
 */
export type WatchedJobLease = Readonly<{
  scope: JobScope;
  revision: number;
  remoteId: BackgroundJob.Id;
  incarnation: number;
  observer: string;
  readSequence: number;
}>;

/**
 * Fenced lease identifying one cancellation attempt on a watched background
 * job by scope, session revision, remote ID, ownership incarnation, and
 * attempt number.
 */
export type CancelLease = Readonly<{
  scope: JobScope;
  revision: number;
  remoteId: BackgroundJob.Id;
  incarnation: number;
  attempt: number;
}>;

/**
 * Settlement outcome reported to `WatchedBackgroundJobsStore.settleCancel`
 * when a cancellation request completes or fails.
 */
export type CancelOutcome =
  | "accepted"
  | "refused"
  | "transient"
  | "unavailable"
  | "stale";

/** Cancellation slot state carried on a watched background job record. */
export type WatchedJobCancellationState = Readonly<{
  status: "idle" | "pending";
  awaitingConfirmation: boolean;
  feedback: "refused" | "cancelFailed" | undefined;
  attempt: number;
}>;

/** Outcome passed into `WatchedBackgroundJobsStore.acceptRead`. */
export type WatchedJobReadResult =
  | BackgroundJob.T
  | undefined
  | Readonly<{ kind: "row"; job: BackgroundJob.T }>
  | Readonly<{ kind: "missing" }>
  | Readonly<{ kind: "denied" }>;

/** Immutable public view of one watched background job in a session scope. */
export type WatchedBackgroundJob = Readonly<{
  scope: JobScope;
  remoteId: BackgroundJob.Id;
  status: "active" | "settled";
  localId: JobId | undefined;
  lastRow: BackgroundJob.T | undefined;
  confirmedRevision: number | undefined;
  hasTransientReadFailure: boolean;
  readSequence: number;
  incarnation: number;
  owner: string | undefined;
  currentLease: WatchedJobLease | undefined;
  cancellation: WatchedJobCancellationState;
  lastWokenAt: number | undefined;
  wakeInFlight: boolean;
  dismissed: boolean;
  suppressPanelEntry: boolean;
}>;

/** Panel-mirror visibility flags returned for one `(scope, remoteId)` pair. */
export type WatchedJobMirrorState = Readonly<{
  localId: JobId | undefined;
  settled: boolean;
  retired: boolean;
  dismissed: boolean;
  suppressPanelEntry: boolean;
  hasBeenActive: boolean;
}>;

/** Internal mutable watch record held inside a `ScopeBucket`. */
export type MutableWatchedJob = {
  scope: JobScope;
  remoteId: BackgroundJob.Id;
  status: "active" | "settled";
  lastRow: BackgroundJob.T | undefined;
  confirmedRevision: number | undefined;
  hasBeenActive: boolean;
  hasTransientReadFailure: boolean;
  readSequence: number;
  incarnation: number;
  owner: string | undefined;
  subscribers: string[];
  currentLease: WatchedJobLease | undefined;
  verifiedLease: WatchedJobLease | undefined;
  cancellation: WatchedJobCancellationState;
  cancelAttempt: number;
  cancelLease: CancelLease | undefined;
  cancelReconcileAfterSequence: number | undefined;
  pendingCancelFeedback: "refused" | undefined;
  lastWokenAt: number | undefined;
  wakeFlight: WatchedJobLease | undefined;
  snapshot: WatchedBackgroundJob | undefined;
};

/** Per-scope state container isolating watches, panel links, and markers. */
export type ScopeBucket = {
  scope: JobScope;
  watches: Map<string, MutableWatchedJob>;
  localIds: Map<string, JobId>;
  settled: Set<string>;
  retiredAt: Map<string, number>;
  dismissed: Set<string>;
  suppressedPanel: Set<string>;
  activeIdsSnapshot: readonly BackgroundJob.Id[] | undefined;
};

/** Root mutable state container managed by `WatchedBackgroundJobsStore`. */
export type WatchedJobsRuntimeState = {
  version: number;
  incarnationCounter: number;
  retirementSequence: number;
  scopes: Map<string, ScopeBucket>;
};

/** Live bucket and watch pair returned when a read or wake lease is current. */
export type CurrentLeaseTarget = Readonly<{
  bucket: ScopeBucket;
  watch: MutableWatchedJob;
}>;

/** Watch-registration and ownership updater methods on the store. */
export type WatchedJobWatchUpdaters = {
  follow: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
    options?: Readonly<{ startedAtSequence?: number }>,
  ) => boolean;
  claim: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
    subscriber: string,
  ) => boolean;
  release: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
    subscriber: string,
  ) => void;
};

/** Leased read-lifecycle updater methods on the store. */
export type WatchedJobReadUpdaters = {
  beginRead: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
    options?: Readonly<{ subscriber?: string; revision?: number }>,
  ) => WatchedJobLease | undefined;
  acceptRead: (
    lease: Readonly<WatchedJobLease>,
    result: WatchedJobReadResult,
  ) => boolean;
};

/** Wake-budget, retirement, and scope-teardown updater methods on the store. */
export type WatchedJobWakeUpdaters = {
  reserveWake: (lease: Readonly<WatchedJobLease>, now: number) => boolean;
  settleWake: (lease: Readonly<WatchedJobLease>) => void;
  retire: (scope: Readonly<JobScope>, id: BackgroundJob.Id) => void;
  clearScope: (scope: Readonly<JobScope>) => void;
};

/** Panel-mirror local-ID linkage updater methods on the store. */
export type WatchedJobMirrorUpdaters = {
  bindLocalId: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
    localId: JobId,
  ) => void;
  detachLocalId: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
  ) => JobId | undefined;
  markPanelSuppressed: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
  ) => void;
};

/** Cancellation reservation, settlement, and read-failure updater methods. */
export type WatchedJobCancelUpdaters = {
  beginCancel: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
  ) => CancelLease | undefined;
  settleCancel: (lease: Readonly<CancelLease>, outcome: CancelOutcome) => void;
  abandonCancel: (lease: Readonly<CancelLease>) => void;
  recordReadFailure: (lease: Readonly<WatchedJobLease>) => void;
};

/** Dismissal-pruning and test-reset updater methods on the store. */
export type WatchedJobTestUpdaters = {
  pruneDismissed: () => void;
  resetState: () => void;
};

/** Read-only getter methods exposed by `WatchedBackgroundJobsStore`. */
export type WatchedJobGetters = {
  getVersion: () => number;
  getRetirementSequence: () => number;
  get: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
  ) => WatchedBackgroundJob | undefined;
  activeIds: (scope: Readonly<JobScope>) => readonly BackgroundJob.Id[];
  getMirrorState: (
    scope: Readonly<JobScope>,
    id: BackgroundJob.Id,
  ) => WatchedJobMirrorState;
};

/** Combined updater surface wired into `createExternalStore`. */
export type WatchedJobUpdaters = WatchedJobWatchUpdaters &
  WatchedJobReadUpdaters &
  WatchedJobCancelUpdaters &
  WatchedJobWakeUpdaters &
  WatchedJobMirrorUpdaters &
  WatchedJobTestUpdaters;
