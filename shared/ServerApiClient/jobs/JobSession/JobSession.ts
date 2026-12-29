import { JobSessionLifecycleHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionLifecycleHelpers.ts";
import { JobSessionPlatformHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionPlatformHelpers.ts";
import { JobSessionStateHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionStateHelpers.ts";
import type {
  JobScope,
  JobSessionDeps,
  JobSessionSnapshot,
  JobSessionWebRefresher,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession.types.ts";
import type { SessionRuntime } from "$/ServerApiClient/jobs/JobSession/JobSessionStateHelpers.ts";
import type { AuthChangeEvent } from "@supabase/supabase-js";

export type {
  DesktopJobScope,
  JobScope,
  JobSessionDeps,
  JobSessionSnapshot,
  JobSessionState,
  JobSessionWebRefresher,
  JobTicket,
  WebJobScope,
  WebSessionReadResult,
  WebSessionRefreshResult,
} from "$/ServerApiClient/jobs/JobSession/JobSession.types.ts";

let state = JobSessionLifecycleHelpers.createInitialState();
let deps: JobSessionDeps = _buildDefaultDeps();

function _buildDefaultDeps(): JobSessionDeps {
  return JobSessionPlatformHelpers.createDefaultDeps({
    isCurrent: (scope, revision) => {
      return JobSessionStateHelpers.isCurrent(state, scope, revision);
    },
  });
}

function _notify(): void {
  Array.from(state.listeners).forEach((listener) => {
    listener();
  });
}

function _syncTimer(): void {
  JobSessionLifecycleHelpers.syncRecoveryTimer({
    state,
    deps,
    onRecoveryTick: () => {
      void _runCoalescedCheck(state.listeners.size > 0);
    },
  });
}

function _onOnlineEvent(): void {
  if (!deps.isOnline() || state.inTransition) {
    return;
  }
  JobSessionLifecycleHelpers.clearRecoveryTimer(state);
  if (state.rootBootstrapPending) {
    void _runCoalescedCheck(state.listeners.size > 0);
    return;
  }
  if (state.rootUserId === undefined || state.snapshot.state === "ready") {
    return;
  }
  if (state.snapshot.state === "suspended" && state.requiresForcedRefresh) {
    if (state.listeners.size > 0) {
      void _runCoalescedCheck(true);
    }
    return;
  }
  void _runCoalescedCheck(state.listeners.size > 0);
}

function _onOfflineEvent(): void {
  JobSessionLifecycleHelpers.clearRecoveryTimer(state);
  const current = state.snapshot;
  if (
    current.scope !== undefined &&
    (current.state === "ready" || current.state === "suspended")
  ) {
    state.authEpoch += 1;
    JobSessionLifecycleHelpers.abortActiveCheck(state);
    state.requiresForcedRefresh = true;
    state.revision += 1;
    state.snapshot = Object.freeze({
      scope: current.scope,
      state: "suspended",
      revision: state.revision,
    });
    _notify();
  }
}

function _syncListeners(): void {
  JobSessionLifecycleHelpers.syncWindowListeners({
    state,
    deps,
    onOnline: _onOnlineEvent,
    onOffline: _onOfflineEvent,
  });
}

function _scheduleDeferredCheck(allowForcedRefresh: boolean): void {
  if (state.rootAttachedCount === 0 && state.listeners.size === 0) {
    return;
  }
  const scheduledEpoch = state.authEpoch;
  void Promise.resolve().then(() => {
    if (state.authEpoch !== scheduledEpoch || state.inTransition) {
      return;
    }
    void _runCoalescedCheck(allowForcedRefresh);
  });
}

const runtime: SessionRuntime = {
  getState: () => {
    return state;
  },
  getDeps: () => {
    return deps;
  },
  notify: _notify,
  syncTimer: _syncTimer,
  runCoalescedCheck: _runCoalescedCheck,
  scheduleDeferredCheck: _scheduleDeferredCheck,
};

function _runCoalescedCheck(allowForcedRefresh: boolean): Promise<void> {
  const startEpoch = state.authEpoch;
  const existing = state.inFlightCheck;
  if (existing !== undefined && existing.epoch === startEpoch) {
    if (existing.allowForcedRefresh || !allowForcedRefresh) {
      return existing.promise;
    }
    return existing.promise.then(() => {
      if (
        state.authEpoch === startEpoch &&
        state.snapshot.state === "suspended" &&
        state.requiresForcedRefresh
      ) {
        return _runCoalescedCheck(true);
      }
      return undefined;
    });
  }
  JobSessionLifecycleHelpers.clearRecoveryTimer(state);
  const promise = JobSessionStateHelpers.executeVerification({
    runtime,
    startEpoch,
    allowForcedRefresh,
  }).finally(() => {
    if (state.inFlightCheck?.promise === promise) {
      state.inFlightCheck = undefined;
    }
    _syncTimer();
  });
  state.inFlightCheck = { epoch: startEpoch, allowForcedRefresh, promise };
  return promise;
}

function _subscribe(listener: () => void): () => void {
  state.listeners.add(listener);
  _syncListeners();
  if (
    !state.inTransition &&
    state.rootUserId !== undefined &&
    deps.isOnline() &&
    (state.snapshot.state === "suspended" ||
      state.snapshot.state === "checking")
  ) {
    _scheduleDeferredCheck(true);
  }
  _syncTimer();
  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    state.listeners.delete(listener);
    _syncListeners();
    _syncTimer();
  };
}

function _attachRoot(
  options: Readonly<{ onBootstrapRetry: () => Promise<void> }>,
): () => void {
  state.rootAttachedCount += 1;
  state.onBootstrapRetry = options.onBootstrapRetry;
  _syncListeners();
  _syncTimer();
  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    state.rootAttachedCount = Math.max(0, state.rootAttachedCount - 1);
    if (state.rootAttachedCount === 0) {
      state.onBootstrapRetry = undefined;
      state.rootBootstrapPending = false;
      JobSessionLifecycleHelpers.disconnectMarkerObserver(state);
    }
    _syncListeners();
    _syncTimer();
  };
}

function _markRootBootstrapPending(
  options?: Readonly<{ fromFailedTransition?: boolean }>,
): void {
  if (options?.fromFailedTransition) {
    if (!state.inTransition) {
      return;
    }
    state.inTransition = false;
  } else if (state.inTransition) {
    return;
  }
  state.rootBootstrapPending = true;
  JobSessionLifecycleHelpers.observeDelayedDesktopMarker({
    state,
    deps,
    onReady: () => {
      if (state.rootBootstrapPending) {
        void _runCoalescedCheck(state.listeners.size > 0);
      }
    },
  });
  _syncTimer();
}

function _resetForTests(): void {
  JobSessionLifecycleHelpers.abortActiveCheck(state);
  JobSessionLifecycleHelpers.clearRecoveryTimer(state);
  JobSessionLifecycleHelpers.disconnectMarkerObserver(state);
  if (state.attachedEventTarget !== undefined) {
    state.attachedEventTarget.removeEventListener("online", _onOnlineEvent);
    state.attachedEventTarget.removeEventListener("offline", _onOfflineEvent);
  }
  state = JobSessionLifecycleHelpers.createInitialState();
  deps = _buildDefaultDeps();
}

/**
 * Process-wide ownership and readiness coordinator for authenticated
 * background job access on web and desktop.
 *
 * Fed synchronously by `useAuth` and `AuthClient` transitions, and subscribed
 * to by background job clients, hooks, and stores so every request is fenced
 * against the active platform session scope and revision without exposing
 * credentials.
 */
export const JobSession = {
  /** Returns the current frozen, referentially stable session snapshot. */
  getSnapshot: (): JobSessionSnapshot => {
    return state.snapshot;
  },

  /** Subscribes to snapshot changes and returns an idempotent cleanup hook. */
  subscribe: _subscribe,

  /** Synchronously fences work when manual sign-in or sign-out starts. */
  beginTransition: (): void => {
    JobSessionStateHelpers.beginTransition(runtime);
  },

  /** Records an auth event synchronously and schedules async checks. */
  observe: (event: AuthChangeEvent, userId: string | undefined): void => {
    JobSessionStateHelpers.observe({ runtime, event, userId });
  },

  /** Coalesces and runs live platform and session verification or recovery. */
  recheck: (): Promise<void> => {
    return _runCoalescedCheck(true);
  },

  /** Suspends the active owner when `ticket` matches the current revision. */
  suspend: (ticket: Readonly<JobTicket>): void => {
    JobSessionStateHelpers.suspend(runtime, ticket);
  },

  /** Reports whether `scope` and `revision` still match the active ticket. */
  isCurrent: (scope: Readonly<JobScope>, revision: number): boolean => {
    return JobSessionStateHelpers.isCurrent(state, scope, revision);
  },

  /** Attaches root auth lifecycle and bootstrap retry ownership. */
  attachRoot: _attachRoot,

  /** Marks initial root lookup unavailable so shared recovery retries. */
  markRootBootstrapPending: _markRootBootstrapPending,

  /** Installs or clears the forced web refresher used during recovery. */
  setWebRefresher: (refresher: JobSessionWebRefresher | undefined): void => {
    state.customWebRefresher = refresher;
  },

  /** Test-only seam for injecting deterministic clocks and probes. */
  __configureForTests: (
    overrides: Readonly<Partial<JobSessionDeps>> | undefined,
  ): void => {
    deps =
      overrides === undefined
        ? _buildDefaultDeps()
        : { ..._buildDefaultDeps(), ...overrides };
    _syncListeners();
  },

  /** Test-only seam clearing singleton state, timers, and listeners. */
  __resetForTests: _resetForTests,
};
