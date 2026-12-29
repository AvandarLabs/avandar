import { JobSessionLifecycleHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionLifecycleHelpers.ts";
import { JobSessionPlatformHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionPlatformHelpers.ts";
import type {
  JobScope,
  JobSessionDeps,
  JobSessionVerifyContext,
} from "$/ServerApiClient/jobs/JobSession/JobSession.types.ts";
import type { MutableSessionState } from "$/ServerApiClient/jobs/JobSession/JobSessionLifecycleHelpers.ts";

/** Runtime controller passed from `JobSession` into state helpers. */
export type SessionRuntime = {
  getState: () => MutableSessionState;
  getDeps: () => JobSessionDeps;
  notify: () => void;
  syncTimer: () => void;
  runCoalescedCheck: (options: {
    explicit: boolean;
    consumerDriven: boolean;
  }) => Promise<void>;
  scheduleDeferredCheck: (consumerOnly: boolean) => void;
};

/** Parameters for building a `JobSessionVerifyContext` for one check. */
export type VerifyContextOptions = {
  runtime: Readonly<SessionRuntime>;
  startEpoch: number;
  expectedUserId: string;
  canForceRefresh: () => boolean;
  beginForcedRefresh: () => void;
  signal: AbortSignal;
};

type VerifyCallbacks = Omit<
  JobSessionVerifyContext,
  | "deps"
  | "expectedUserId"
  | "canForceRefresh"
  | "beginForcedRefresh"
  | "signal"
>;

function _commitReady(options: {
  runtime: Readonly<SessionRuntime>;
  scope: JobScope;
}): void {
  const { runtime, scope } = options;
  const state = runtime.getState();
  const current = state.snapshot;
  state.needsFreshGeneration = false;
  state.requiresForcedRefresh = false;
  if (
    current.state === "ready" &&
    current.scope !== undefined &&
    JobSessionPlatformHelpers.isSameScope(current.scope, scope)
  ) {
    runtime.syncTimer();
    return;
  }
  state.revision += 1;
  state.snapshot = Object.freeze({
    scope,
    state: "ready",
    revision: state.revision,
  });
  JobSessionLifecycleHelpers.clearRecoveryTimer(state);
  runtime.notify();
}

function _commitSuspended(options: {
  runtime: Readonly<SessionRuntime>;
  scope: JobScope;
}): void {
  const { runtime, scope } = options;
  const state = runtime.getState();
  state.needsFreshGeneration = false;
  state.requiresForcedRefresh = true;
  state.revision += 1;
  state.snapshot = Object.freeze({
    scope,
    state: "suspended",
    revision: state.revision,
  });
  runtime.notify();
  runtime.syncTimer();
}

function _commitSignedOut(runtime: Readonly<SessionRuntime>): void {
  const state = runtime.getState();
  state.rootKnown = true;
  state.rootUserId = undefined;
  state.inTransition = false;
  state.rootBootstrapPending = false;
  state.needsFreshGeneration = true;
  state.requiresForcedRefresh = false;
  state.authEpoch += 1;
  JobSessionLifecycleHelpers.abortActiveCheck(state);
  JobSessionLifecycleHelpers.clearRecoveryTimer(state);
  JobSessionLifecycleHelpers.disconnectMarkerObserver(state);
  if (
    state.snapshot.state === "signedOut" &&
    state.snapshot.scope === undefined
  ) {
    return;
  }
  state.revision += 1;
  state.snapshot = Object.freeze({
    state: "signedOut",
    revision: state.revision,
  });
  runtime.notify();
}

function _makeVerifyCallbacks(options: {
  runtime: Readonly<SessionRuntime>;
  startEpoch: number;
  signal: AbortSignal;
}): VerifyCallbacks {
  const { runtime, startEpoch, signal } = options;
  const state = runtime.getState();
  return {
    isEpochCurrent: () => {
      return state.authEpoch === startEpoch && !signal.aborted;
    },
    getCurrentSnapshot: () => {
      return state.snapshot;
    },
    needsFreshGeneration: () => {
      return state.needsFreshGeneration;
    },
    requiresForcedRefresh: () => {
      return state.requiresForcedRefresh;
    },
    nextLocalGeneration: () => {
      state.localGeneration += 1;
      return state.localGeneration;
    },
    commitReady: (scope) => {
      _commitReady({ runtime, scope });
    },
    commitSuspended: (scope) => {
      _commitSuspended({ runtime, scope });
    },
    commitSignedOut: () => {
      _commitSignedOut(runtime);
    },
    keepChecking: runtime.syncTimer,
  };
}

function _buildVerifyContext(
  options: VerifyContextOptions,
): JobSessionVerifyContext {
  const {
    runtime,
    startEpoch,
    expectedUserId,
    canForceRefresh,
    beginForcedRefresh,
    signal,
  } = options;
  const state = runtime.getState();
  const baseDeps = runtime.getDeps();
  const deps =
    state.customWebRefresher === undefined
      ? baseDeps
      : { ...baseDeps, refreshWebSession: state.customWebRefresher };
  return {
    deps,
    expectedUserId,
    canForceRefresh,
    beginForcedRefresh,
    signal,
    ..._makeVerifyCallbacks({ runtime, startEpoch, signal }),
  };
}

/**
 * Snapshot commit and verification context builders used exclusively by
 * `JobSessionStateHelpers`.
 */
export const JobSessionCommitHelpers = {
  /** Promotes `scope` to `"ready"` and notifies subscribers if changed. */
  commitReady: _commitReady,
  /** Suspends `scope`, advances revision, and syncs recovery if eligible. */
  commitSuspended: _commitSuspended,
  /** Retires ownership to `"signedOut"`, aborting checks and timers. */
  commitSignedOut: _commitSignedOut,
  /** Builds a `JobSessionVerifyContext` bound to `startEpoch`. */
  buildVerifyContext: _buildVerifyContext,
};
