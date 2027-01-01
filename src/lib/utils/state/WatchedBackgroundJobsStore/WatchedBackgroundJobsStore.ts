import { createExternalStore } from "@/lib/utils/state/createExternalStore";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "./WatchedBackgroundJobsStoreScopeHelpers";
import { WatchedBackgroundJobsStoreUpdaters } from "./WatchedBackgroundJobsStoreUpdaters";
import { WatchedBackgroundJobsStoreWakeHelpers } from "./WatchedBackgroundJobsStoreWakeHelpers";
import type { WatchedJobsRuntimeState } from "./WatchedBackgroundJobsStore.types";

export type {
  CancelLease,
  CancelOutcome,
  WatchedBackgroundJob,
  WatchedJobCancellationState,
  WatchedJobLease,
  WatchedJobMirrorState,
  WatchedJobReadResult,
} from "./WatchedBackgroundJobsStore.types";

const runtimeState =
  WatchedBackgroundJobsStoreScopeHelpers.createInitialState();

const progressObservers = new Set<symbol>();
let unsubscribeProgressStore: (() => void) | undefined;

const baseStore = createExternalStore({
  initialState: runtimeState,
  builder: (state: WatchedJobsRuntimeState) => {
    return {
      getters: WatchedBackgroundJobsStoreUpdaters.createGetters(state),
      updaters: WatchedBackgroundJobsStoreUpdaters.createUpdaters(state),
    };
  },
});

function _observeProgressStore(): () => void {
  const token = Symbol("progressObserver");
  progressObservers.add(token);
  if (unsubscribeProgressStore === undefined) {
    unsubscribeProgressStore = JobProgressStore.subscribe(() => {
      if (
        WatchedBackgroundJobsStoreWakeHelpers.hasMissingLocalIds(runtimeState)
      ) {
        baseStore.pruneDismissed();
      }
    });
  }
  return () => {
    if (!progressObservers.delete(token)) {
      return;
    }
    if (
      progressObservers.size === 0 &&
      unsubscribeProgressStore !== undefined
    ) {
      unsubscribeProgressStore();
      unsubscribeProgressStore = undefined;
    }
  };
}

function _resetForTests(): void {
  if (unsubscribeProgressStore !== undefined) {
    unsubscribeProgressStore();
    unsubscribeProgressStore = undefined;
  }
  progressObservers.clear();
  baseStore.resetState();
}

/**
 * Session-scoped ownership store for watched server background jobs, managing
 * single-subscriber polling election, leased read fencing, wake cooldown and
 * single-flight suppression, settlement/retirement markers, and panel
 * dismissal cleanup.
 *
 * Use it wherever views watch a server background job, for example a progress
 * panel and a progress hook, so several views can watch one remote job without
 * duplicate polls, stale overwrites, or cross-session leaks.
 */
export const WatchedBackgroundJobsStore = {
  /** Subscribes to store changes and returns an unsubscribe cleanup. */
  subscribe: baseStore.subscribe,
  /** Returns the changed-only snapshot version for React subscriptions. */
  getVersion: baseStore.getVersion,
  /** Returns the monotonic visibility-retirement counter across scopes. */
  getRetirementSequence: baseStore.getRetirementSequence,
  /** Returns the immutable watched record for `(scope, id)`, if present. */
  get: baseStore.get,
  /** Returns every active watched remote job ID inside `scope`. */
  activeIds: baseStore.activeIds,
  /** Registers an active watch in `scope`, deduplicating and honoring marks. */
  follow: baseStore.follow,
  /** Elects one mounted subscriber to poll `(scope, id)` without reset. */
  claim: baseStore.claim,
  /** Releases `subscriber` and hands polling ownership to the next waiter. */
  release: baseStore.release,
  /** Starts a fenced read for the owner (optional `{ subscriber }`). */
  beginRead: baseStore.beginRead,
  /** Applies a read row, missing, or denied result when `lease` is current. */
  acceptRead: baseStore.acceptRead,
  /** Synchronously reserves a wake flight and persists cooldown timestamp. */
  reserveWake: baseStore.reserveWake,
  /** Releases the in-flight wake slot only when `lease` matches it. */
  settleWake: baseStore.settleWake,
  /** Retires `(scope, id)`, erasing its row and panel until a newer list. */
  retire: baseStore.retire,
  /** Removes all watches, markers, and panel entries owned by `scope`. */
  clearScope: baseStore.clearScope,
  /** Attaches one shared `JobProgressStore` listener per root lifecycle. */
  observeProgressStore: _observeProgressStore,
  /** Reads panel-mirror ownership and suppression flags for `(scope, id)`. */
  getMirrorState: baseStore.getMirrorState,
  /** Associates an owned local `JobProgressStore` ID with `(scope, id)`. */
  bindLocalId: baseStore.bindLocalId,
  /** Detaches and returns the owned local `JobProgressStore` ID, if any. */
  detachLocalId: baseStore.detachLocalId,
  /** Marks `(scope, id)` so panel entry creation is suppressed. */
  markPanelSuppressed: baseStore.markPanelSuppressed,
  /** Prunes owned local IDs that no longer exist in `JobProgressStore`. */
  pruneDismissed: baseStore.pruneDismissed,
  /** Reserves a fenced cancellation lease for a confirmed active watch. */
  beginCancel: baseStore.beginCancel,
  /** Settles a matching cancellation lease and invalidates prior reads. */
  settleCancel: baseStore.settleCancel,
  /** Releases an abandoned in-flight lease to awaiting-confirmation state. */
  abandonCancel: baseStore.abandonCancel,
  /** Records a transient read failure against a current read lease. */
  recordReadFailure: baseStore.recordReadFailure,
  /** Test-only seam clearing all scopes, watches, and listeners. */
  __resetForTests: _resetForTests,
};
