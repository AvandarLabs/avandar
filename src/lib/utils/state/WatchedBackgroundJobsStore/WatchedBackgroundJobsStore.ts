import { createExternalStore } from "@/lib/utils/state/createExternalStore";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "./WatchedBackgroundJobsStoreScopeHelpers";
import { WatchedBackgroundJobsStoreUpdaters } from "./WatchedBackgroundJobsStoreUpdaters";
import { WatchedBackgroundJobsStoreWakeHelpers } from "./WatchedBackgroundJobsStoreWakeHelpers";
import type { WatchedJobsRuntimeState } from "./WatchedBackgroundJobsStore.types";

export type {
  WatchedBackgroundJob,
  WatchedJobCancellationState,
  WatchedJobLease,
  WatchedJobMirrorState,
  WatchedJobReadResult,
} from "./WatchedBackgroundJobsStore.types";

const runtimeState =
  WatchedBackgroundJobsStoreScopeHelpers.createInitialState();

let progressObserverCount = 0;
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
  progressObserverCount += 1;
  if (unsubscribeProgressStore === undefined) {
    unsubscribeProgressStore = JobProgressStore.subscribe(() => {
      if (
        WatchedBackgroundJobsStoreWakeHelpers.hasMissingLocalIds(runtimeState)
      ) {
        baseStore.pruneDismissed();
      }
    });
  }
  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    progressObserverCount = Math.max(0, progressObserverCount - 1);
    if (progressObserverCount === 0 && unsubscribeProgressStore !== undefined) {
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
  progressObserverCount = 0;
  baseStore.resetState();
}

/**
 * Session-scoped ownership store for watched server background jobs, managing
 * single-subscriber polling election, leased read fencing, wake cooldown and
 * single-flight suppression, settlement/retirement markers, and panel
 * dismissal cleanup.
 *
 * Used by `BackgroundJobProgressMirror`, `JobProgressPanel`, and background
 * job hooks so multiple views can watch one remote job without duplicate polls,
 * stale overwrites, or cross-session leaks.
 */
export const WatchedBackgroundJobsStore = {
  subscribe: baseStore.subscribe,
  getVersion: baseStore.getVersion,
  get: baseStore.get,
  activeIds: baseStore.activeIds,
  follow: baseStore.follow,
  claim: baseStore.claim,
  release: baseStore.release,
  beginRead: baseStore.beginRead,
  acceptRead: baseStore.acceptRead,
  reserveWake: baseStore.reserveWake,
  settleWake: baseStore.settleWake,
  retire: baseStore.retire,
  clearScope: baseStore.clearScope,
  observeProgressStore: _observeProgressStore,
  getMirrorState: baseStore.getMirrorState,
  bindLocalId: baseStore.bindLocalId,
  detachLocalId: baseStore.detachLocalId,
  markPanelSuppressed: baseStore.markPanelSuppressed,
  pruneDismissed: baseStore.pruneDismissed,
  __setCancelPendingForTests: baseStore.__setCancelPendingForTests,
  __resetForTests: _resetForTests,
};
