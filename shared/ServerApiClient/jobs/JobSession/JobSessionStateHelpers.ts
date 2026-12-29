import { JobSessionCommitHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionCommitHelpers.ts";
import { JobSessionLifecycleHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionLifecycleHelpers.ts";
import { JobSessionPlatformHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionPlatformHelpers.ts";
import { JobSessionVerifyHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionVerifyHelpers.ts";
import type {
  JobScope,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession.types.ts";
import type {
  SessionRuntime,
  VerifyContextOptions,
} from "$/ServerApiClient/jobs/JobSession/JobSessionCommitHelpers.ts";
import type { MutableSessionState } from "$/ServerApiClient/jobs/JobSession/JobSessionLifecycleHelpers.ts";
import type { Platform } from "$/platform/types/Platform.types.ts";
import type { AuthChangeEvent } from "@supabase/supabase-js";

export type { SessionRuntime } from "$/ServerApiClient/jobs/JobSession/JobSessionCommitHelpers.ts";

function _isCurrent(
  state: Readonly<MutableSessionState>,
  scope: Readonly<JobScope>,
  revision: number,
): boolean {
  const current = state.snapshot;
  if (current.scope === undefined || current.revision !== revision) {
    return false;
  }
  return JobSessionPlatformHelpers.isSameScope(current.scope, scope);
}

function _suspendOnVerifyFailure(options: {
  runtime: Readonly<SessionRuntime>;
  expectedUserId: string;
}): void {
  const { runtime, expectedUserId } = options;
  JobSessionLifecycleHelpers.suspendMatchingOwner({
    state: runtime.getState(),
    expectedUserId,
    onSuspend: (scope) => {
      JobSessionCommitHelpers.commitSuspended({ runtime, scope });
    },
    onKeepChecking: runtime.syncTimer,
  });
}

async function _dispatchPlatformVerification(
  options: VerifyContextOptions & { platform: Platform },
): Promise<void> {
  const verifyContext = JobSessionCommitHelpers.buildVerifyContext(options);
  if (options.platform === "web") {
    await JobSessionVerifyHelpers.verifyWebSession(verifyContext);
    return;
  }
  await JobSessionVerifyHelpers.verifyDesktopSession(verifyContext);
}

async function _verifyCurrentOwner(options: {
  runtime: Readonly<SessionRuntime>;
  startEpoch: number;
  expectedUserId: string;
  allowForcedRefresh: boolean;
}): Promise<void> {
  const { runtime, startEpoch, expectedUserId, allowForcedRefresh } = options;
  const state = runtime.getState();
  const deps = runtime.getDeps();
  JobSessionLifecycleHelpers.abortActiveCheck(state);
  const controller = new AbortController();
  state.activeCheckController = controller;
  try {
    const platform = await deps.waitForPlatform(controller.signal);
    if (controller.signal.aborted || state.authEpoch !== startEpoch) {
      return;
    }
    if (!deps.isOnline()) {
      _suspendOnVerifyFailure({ runtime, expectedUserId });
      return;
    }
    await _dispatchPlatformVerification({
      runtime,
      startEpoch,
      expectedUserId,
      allowForcedRefresh,
      signal: controller.signal,
      platform,
    });
  } catch {
    if (!controller.signal.aborted && state.authEpoch === startEpoch) {
      _suspendOnVerifyFailure({ runtime, expectedUserId });
    }
  } finally {
    if (state.activeCheckController === controller) {
      state.activeCheckController = undefined;
    }
  }
}

type PendingBootstrapOptions = {
  runtime: Readonly<SessionRuntime>;
  startEpoch: number;
  allowForcedRefresh: boolean;
  isForcedRefreshRequested: () => boolean;
  bootstrapRetry: () => Promise<void>;
};

async function _runPendingBootstrap(
  options: PendingBootstrapOptions,
): Promise<boolean> {
  const {
    runtime,
    startEpoch,
    allowForcedRefresh,
    isForcedRefreshRequested,
    bootstrapRetry,
  } = options;
  const state = runtime.getState();
  await bootstrapRetry();
  if (state.rootBootstrapPending) {
    return true;
  }
  if (state.authEpoch === startEpoch) {
    return false;
  }
  if (state.inFlightCheck?.epoch === startEpoch) {
    state.inFlightCheck = undefined;
  }
  if (
    !state.inTransition &&
    state.rootUserId !== undefined &&
    state.snapshot.state !== "ready"
  ) {
    const shouldForceRefresh =
      allowForcedRefresh ||
      isForcedRefreshRequested() ||
      state.activeListeners.size > 0;
    await runtime.runCoalescedCheck({
      allowForcedRefresh: shouldForceRefresh,
      consumerDriven: false,
    });
  }
  return true;
}

async function _executeVerification(options: {
  runtime: Readonly<SessionRuntime>;
  startEpoch: number;
  allowForcedRefresh: boolean;
  isForcedRefreshRequested: () => boolean;
}): Promise<void> {
  const { runtime, startEpoch, allowForcedRefresh } = options;
  const state = runtime.getState();
  const bootstrapRetry = JobSessionLifecycleHelpers.getBootstrapRetry(state);
  if (state.rootBootstrapPending && bootstrapRetry !== undefined) {
    const handled = await _runPendingBootstrap({ ...options, bootstrapRetry });
    if (handled) {
      return;
    }
  }
  const expectedUserId = state.rootUserId;
  if (state.inTransition || expectedUserId === undefined) {
    return;
  }
  await _verifyCurrentOwner({
    runtime,
    startEpoch,
    expectedUserId,
    allowForcedRefresh,
  });
}

function _beginTransition(runtime: Readonly<SessionRuntime>): void {
  const state = runtime.getState();
  state.inTransition = true;
  state.needsFreshGeneration = true;
  state.rootUserId = undefined;
  state.rootBootstrapPending = false;
  state.requiresForcedRefresh = false;
  state.authEpoch += 1;
  JobSessionLifecycleHelpers.abortActiveCheck(state);
  JobSessionLifecycleHelpers.clearRecoveryTimer(state);
  JobSessionLifecycleHelpers.disconnectMarkerObserver(state);
  state.revision += 1;
  state.snapshot = Object.freeze({
    state: "checking",
    revision: state.revision,
  });
  runtime.notify();
}

function _tryReuseSameUser(options: {
  runtime: Readonly<SessionRuntime>;
  userId: string;
}): boolean {
  const { runtime, userId } = options;
  const state = runtime.getState();
  const current = state.snapshot;
  if (state.inTransition) {
    return false;
  }
  if (
    current.scope !== undefined &&
    current.scope.userId === userId &&
    (current.scope.platform === "desktop") ===
      runtime.getDeps().isDesktopHost()
  ) {
    state.rootUserId = userId;
    if (current.state === "suspended" && state.activeListeners.size > 0) {
      runtime.scheduleDeferredCheck({
        allowForcedRefresh: true,
        consumerOnly: true,
      });
    }
    return true;
  }
  if (
    current.scope === undefined &&
    current.state === "checking" &&
    state.rootUserId === userId
  ) {
    runtime.scheduleDeferredCheck({
      allowForcedRefresh: state.activeListeners.size > 0,
    });
    return true;
  }
  return false;
}

function _resetForNewUser(options: {
  runtime: Readonly<SessionRuntime>;
  userId: string;
}): void {
  const { runtime, userId } = options;
  const state = runtime.getState();
  const current = state.snapshot;
  state.inTransition = false;
  state.needsFreshGeneration = true;
  state.requiresForcedRefresh = false;
  state.rootUserId = userId;
  state.authEpoch += 1;
  JobSessionLifecycleHelpers.abortActiveCheck(state);
  JobSessionLifecycleHelpers.clearRecoveryTimer(state);
  if (current.scope !== undefined || current.state !== "checking") {
    state.revision += 1;
    state.snapshot = Object.freeze({
      state: "checking",
      revision: state.revision,
    });
    runtime.notify();
  }
  runtime.scheduleDeferredCheck({
    allowForcedRefresh: state.activeListeners.size > 0,
  });
}

function _observe(options: {
  runtime: Readonly<SessionRuntime>;
  event: AuthChangeEvent;
  userId: string | undefined;
}): void {
  const { runtime, event, userId } = options;
  const state = runtime.getState();
  const normalizedUserId = JobSessionPlatformHelpers.normalizeUserId(userId);
  if (state.inTransition) {
    if (event === "SIGNED_OUT") {
      JobSessionCommitHelpers.commitSignedOut(runtime);
      return;
    }
    if (event !== "SIGNED_IN" || normalizedUserId === undefined) {
      return;
    }
  }
  if (event === "SIGNED_OUT" || normalizedUserId === undefined) {
    JobSessionCommitHelpers.commitSignedOut(runtime);
    return;
  }
  state.rootKnown = true;
  state.rootBootstrapPending = false;
  JobSessionLifecycleHelpers.disconnectMarkerObserver(state);
  if (_tryReuseSameUser({ runtime, userId: normalizedUserId })) {
    return;
  }
  _resetForNewUser({ runtime, userId: normalizedUserId });
}

function _suspend(
  runtime: Readonly<SessionRuntime>,
  ticket: Readonly<JobTicket>,
): void {
  const state = runtime.getState();
  if (!_isCurrent(state, ticket.scope, ticket.revision)) {
    return;
  }
  state.authEpoch += 1;
  JobSessionLifecycleHelpers.abortActiveCheck(state);
  state.requiresForcedRefresh = true;
  state.revision += 1;
  state.snapshot = Object.freeze({
    scope: state.snapshot.scope,
    state: "suspended",
    revision: state.revision,
  });
  runtime.notify();
  runtime.syncTimer();
}

/**
 * State mutation, transition fencing, and verification dispatch helpers used
 * exclusively by `JobSession`.
 */
export const JobSessionStateHelpers = {
  /** Checks whether `scope` and `revision` match the active snapshot. */
  isCurrent: _isCurrent,
  /** Runs bootstrap retry and platform verification for the active owner. */
  executeVerification: _executeVerification,
  /** Synchronously fences active work on manual sign-in or sign-out start. */
  beginTransition: _beginTransition,
  /** Records an auth event synchronously and schedules deferred checks. */
  observe: _observe,
  /** Suspends the active owner when `ticket` matches the current revision. */
  suspend: _suspend,
};
