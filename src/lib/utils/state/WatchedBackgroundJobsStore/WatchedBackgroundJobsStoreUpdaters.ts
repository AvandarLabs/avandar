import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStoreCancelHelpers } from "./WatchedBackgroundJobsStoreCancelHelpers";
import { WatchedBackgroundJobsStoreScopeHelpers } from "./WatchedBackgroundJobsStoreScopeHelpers";
import { WatchedBackgroundJobsStoreWakeHelpers } from "./WatchedBackgroundJobsStoreWakeHelpers";
import { WatchedBackgroundJobsStoreWatchHelpers } from "./WatchedBackgroundJobsStoreWatchHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type {
  CancelLease,
  CancelOutcome,
  WatchedBackgroundJob,
  WatchedJobCancelUpdaters,
  WatchedJobGetters,
  WatchedJobLease,
  WatchedJobMirrorState,
  WatchedJobMirrorUpdaters,
  WatchedJobReadResult,
  WatchedJobReadUpdaters,
  WatchedJobsRuntimeState,
  WatchedJobTestUpdaters,
  WatchedJobUpdaters,
  WatchedJobWakeUpdaters,
  WatchedJobWatchUpdaters,
} from "./WatchedBackgroundJobsStore.types";

function _bump(options: {
  state: WatchedJobsRuntimeState;
  changed: boolean;
}): void {
  if (options.changed) {
    options.state.version += 1;
  }
}

function _finishIfPresent(localId: JobId | undefined): void {
  if (localId !== undefined) {
    JobProgressStore.finishJob(localId);
  }
}

function _createWatchUpdaters(
  state: WatchedJobsRuntimeState,
): WatchedJobWatchUpdaters {
  return {
    follow: (scope: Readonly<JobScope>, id: BackgroundJob.Id): boolean => {
      const changed = WatchedBackgroundJobsStoreWatchHelpers.follow({
        state,
        scope,
        id,
      });
      _bump({ state, changed });
      return changed;
    },
    claim: (
      scope: Readonly<JobScope>,
      id: BackgroundJob.Id,
      subscriber: string,
    ): boolean => {
      const outcome = WatchedBackgroundJobsStoreWatchHelpers.claim({
        state,
        scope,
        id,
        subscriber,
      });
      _bump({ state, changed: outcome.changed });
      return outcome.isOwner;
    },
    release: (
      scope: Readonly<JobScope>,
      id: BackgroundJob.Id,
      subscriber: string,
    ): void => {
      const changed = WatchedBackgroundJobsStoreWatchHelpers.release({
        state,
        scope,
        id,
        subscriber,
      });
      _bump({ state, changed });
    },
  };
}

function _createReadUpdaters(
  state: WatchedJobsRuntimeState,
): WatchedJobReadUpdaters {
  return {
    beginRead: (
      scope: Readonly<JobScope>,
      id: BackgroundJob.Id,
      options?: Readonly<{ subscriber?: string; revision?: number }>,
    ): WatchedJobLease | undefined => {
      const outcome = WatchedBackgroundJobsStoreWatchHelpers.beginRead({
        state,
        scope,
        id,
        subscriber: options?.subscriber,
        revision: options?.revision,
      });
      _bump({ state, changed: outcome.changed });
      return outcome.lease;
    },
    acceptRead: (
      lease: Readonly<WatchedJobLease>,
      result: WatchedJobReadResult,
    ): boolean => {
      const outcome = WatchedBackgroundJobsStoreWatchHelpers.acceptRead({
        state,
        lease,
        result,
      });
      _bump({ state, changed: outcome.changed });
      _finishIfPresent(outcome.finishLocalId);
      return outcome.accepted;
    },
  };
}

function _createWakeUpdaters(
  state: WatchedJobsRuntimeState,
): WatchedJobWakeUpdaters {
  return {
    reserveWake: (lease: Readonly<WatchedJobLease>, now: number): boolean => {
      const outcome = WatchedBackgroundJobsStoreWakeHelpers.reserveWake({
        state,
        lease,
        now,
      });
      _bump({ state, changed: outcome.changed });
      return outcome.reserved;
    },
    settleWake: (lease: Readonly<WatchedJobLease>): void => {
      const changed = WatchedBackgroundJobsStoreWakeHelpers.settleWake({
        state,
        lease,
      });
      _bump({ state, changed });
    },
    retire: (scope: Readonly<JobScope>, id: BackgroundJob.Id): void => {
      const outcome = WatchedBackgroundJobsStoreWakeHelpers.retire({
        state,
        scope,
        id,
      });
      _bump({ state, changed: outcome.changed });
      _finishIfPresent(outcome.finishLocalId);
    },
    clearScope: (scope: Readonly<JobScope>): void => {
      const outcome = WatchedBackgroundJobsStoreWakeHelpers.clearScope({
        state,
        scope,
      });
      _bump({ state, changed: outcome.changed });
      outcome.finishLocalIds.forEach((localId) => {
        JobProgressStore.finishJob(localId);
      });
    },
  };
}

function _createMirrorUpdaters(
  state: WatchedJobsRuntimeState,
): WatchedJobMirrorUpdaters {
  return {
    bindLocalId: (
      scope: Readonly<JobScope>,
      id: BackgroundJob.Id,
      localId: JobId,
    ): void => {
      const changed = WatchedBackgroundJobsStoreWakeHelpers.bindLocalId({
        state,
        scope,
        id,
        localId,
      });
      _bump({ state, changed });
    },
    detachLocalId: (
      scope: Readonly<JobScope>,
      id: BackgroundJob.Id,
    ): JobId | undefined => {
      const outcome = WatchedBackgroundJobsStoreWakeHelpers.detachLocalId({
        state,
        scope,
        id,
      });
      _bump({ state, changed: outcome.changed });
      return outcome.localId;
    },
    markPanelSuppressed: (
      scope: Readonly<JobScope>,
      id: BackgroundJob.Id,
    ): void => {
      const changed = WatchedBackgroundJobsStoreWakeHelpers.markPanelSuppressed(
        { state, scope, id },
      );
      _bump({ state, changed });
    },
  };
}

function _createCancelUpdaters(
  state: WatchedJobsRuntimeState,
): WatchedJobCancelUpdaters {
  return {
    beginCancel: (
      scope: Readonly<JobScope>,
      id: BackgroundJob.Id,
    ): CancelLease | undefined => {
      const outcome = WatchedBackgroundJobsStoreCancelHelpers.beginCancel({
        state,
        scope,
        id,
      });
      _bump({ state, changed: outcome.changed });
      return outcome.lease;
    },
    settleCancel: (
      lease: Readonly<CancelLease>,
      outcome: CancelOutcome,
    ): void => {
      const changed = WatchedBackgroundJobsStoreCancelHelpers.settleCancel({
        state,
        lease,
        outcome,
      });
      _bump({ state, changed });
    },
    recordReadFailure: (lease: Readonly<WatchedJobLease>): void => {
      const changed =
        WatchedBackgroundJobsStoreCancelHelpers.recordReadFailure({
          state,
          lease,
        });
      _bump({ state, changed });
    },
  };
}

function _createTestUpdaters(
  state: WatchedJobsRuntimeState,
): WatchedJobTestUpdaters {
  return {
    pruneDismissed: (): void => {
      const changed =
        WatchedBackgroundJobsStoreWakeHelpers.pruneMissingLocalIds(state);
      _bump({ state, changed });
    },
    resetState: (): void => {
      state.version = 0;
      state.incarnationCounter = 0;
      state.scopes.clear();
    },
  };
}

function _getWatchedJob(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
}): WatchedBackgroundJob | undefined {
  const { state, scope, id } = options;
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope,
  });
  const watch = bucket?.watches.get(
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(id),
  );
  if (bucket === undefined || watch === undefined) {
    return undefined;
  }
  return WatchedBackgroundJobsStoreScopeHelpers.buildPublicSnapshot({
    bucket,
    watch,
  });
}

function _createGetters(state: WatchedJobsRuntimeState): WatchedJobGetters {
  return {
    getVersion: (): number => {
      return state.version;
    },
    get: (
      scope: Readonly<JobScope>,
      id: BackgroundJob.Id,
    ): WatchedBackgroundJob | undefined => {
      return _getWatchedJob({ state, scope, id });
    },
    activeIds: (scope: Readonly<JobScope>): readonly BackgroundJob.Id[] => {
      return WatchedBackgroundJobsStoreScopeHelpers.getActiveIds({
        state,
        scope,
      });
    },
    getMirrorState: (
      scope: Readonly<JobScope>,
      id: BackgroundJob.Id,
    ): WatchedJobMirrorState => {
      return WatchedBackgroundJobsStoreScopeHelpers.getMirrorState({
        state,
        scope,
        id,
      });
    },
  };
}

function _createUpdaters(state: WatchedJobsRuntimeState): WatchedJobUpdaters {
  return {
    ..._createWatchUpdaters(state),
    ..._createReadUpdaters(state),
    ..._createCancelUpdaters(state),
    ..._createWakeUpdaters(state),
    ..._createMirrorUpdaters(state),
    ..._createTestUpdaters(state),
  };
}

/**
 * Getter and updater builders wired into `createExternalStore` exclusively by
 * `WatchedBackgroundJobsStore`.
 */
export const WatchedBackgroundJobsStoreUpdaters = {
  /** Builds read-only snapshot getters bound to `state`. */
  createGetters: _createGetters,
  /** Builds state-mutating store updaters bound to `state`. */
  createUpdaters: _createUpdaters,
};
