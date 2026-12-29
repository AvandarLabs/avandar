/**
 * Public snapshot, lease, and read-result types along with internal runtime
 * state shapes for `WatchedBackgroundJobsStore`.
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

/** Cancellation slot state carried on a watched background job record. */
export type WatchedJobCancellationState = Readonly<{
  status: "idle" | "pending";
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
  hasBeenActive: boolean;
  readSequence: number;
  incarnation: number;
  owner: string | undefined;
  subscribers: string[];
  currentLease: WatchedJobLease | undefined;
  verifiedLease: WatchedJobLease | undefined;
  cancellation: WatchedJobCancellationState;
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
  retired: Set<string>;
  dismissed: Set<string>;
  suppressedPanel: Set<string>;
  activeIdsSnapshot: readonly BackgroundJob.Id[] | undefined;
};

/** Root mutable state container managed by `WatchedBackgroundJobsStore`. */
export type WatchedJobsRuntimeState = {
  version: number;
  incarnationCounter: number;
  scopes: Map<string, ScopeBucket>;
};
