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
import type {
  InFlightCheck,
  RootBootstrapEntry,
  SessionListenerEntry,
} from "$/ServerApiClient/jobs/JobSession/JobSessionLifecycleHelpers.ts";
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
  Array.from(state.listeners).forEach((entry) => {
    entry.listener();
  });
}

function _syncTimer(): void {
  JobSessionLifecycleHelpers.syncRecoveryTimer({
    state,
    deps,
    onRecoveryTick: () => {
      const hasActive = state.activeListeners.size > 0;
      void _runCoalescedCheck({
        allowForcedRefresh: hasActive,
        consumerDriven: hasActive && !state.rootBootstrapPending,
      });
    },
  });
}

function _onOnlineEvent(): void {
  JobSessionLifecycleHelpers.applyOnlineEvent({
    state,
    deps,
    onCheck: (checkOptions) => {
      void _runCoalescedCheck(checkOptions);
    },
  });
}

function _onOfflineEvent(): void {
  JobSessionLifecycleHelpers.applyOfflineEvent({ state, notify: _notify });
}

function _syncListeners(): void {
  JobSessionLifecycleHelpers.syncWindowListeners({
    state,
    deps,
    onOnline: _onOnlineEvent,
    onOffline: _onOfflineEvent,
  });
}

function _scheduleDeferredCheck(options: {
  allowForcedRefresh: boolean;
  consumerOnly?: boolean;
}): void {
  const { allowForcedRefresh, consumerOnly = false } = options;
  if (
    (consumerOnly && state.activeListeners.size === 0) ||
    (state.rootEntries.size === 0 && state.activeListeners.size === 0)
  ) {
    return;
  }
  const scheduledEpoch = state.authEpoch;
  void Promise.resolve().then(() => {
    const hasActive = state.activeListeners.size > 0;
    if (
      state.authEpoch !== scheduledEpoch ||
      state.inTransition ||
      (consumerOnly && !hasActive) ||
      (state.rootEntries.size === 0 && !hasActive)
    ) {
      return;
    }
    const effectiveAllowForcedRefresh = allowForcedRefresh && hasActive;
    if (
      !effectiveAllowForcedRefresh &&
      state.snapshot.state === "suspended" &&
      state.requiresForcedRefresh
    ) {
      return;
    }
    void _runCoalescedCheck({
      allowForcedRefresh: effectiveAllowForcedRefresh,
      consumerDriven: consumerOnly,
    });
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

function _coalesceExistingCheck(options: {
  existing: InFlightCheck;
  startEpoch: number;
  allowForcedRefresh: boolean;
  consumerDriven: boolean;
}): Promise<void> {
  const { existing, startEpoch, allowForcedRefresh, consumerDriven } = options;
  if (allowForcedRefresh) {
    if (consumerDriven) {
      existing.requestedConsumerRefresh = true;
    } else {
      existing.requestedExplicitRefresh = true;
    }
  }
  if (!consumerDriven) {
    existing.consumerDriven = false;
  }
  if (existing.allowForcedRefresh || !allowForcedRefresh) {
    return existing.promise;
  }
  return existing.promise.then(() => {
    const allowed = !consumerDriven || state.activeListeners.size > 0;
    if (
      allowed &&
      state.authEpoch === startEpoch &&
      state.snapshot.state === "suspended" &&
      state.requiresForcedRefresh
    ) {
      return _runCoalescedCheck({ allowForcedRefresh: true, consumerDriven });
    }
    return undefined;
  });
}

function _runCoalescedCheck(options: {
  allowForcedRefresh: boolean;
  consumerDriven: boolean;
}): Promise<void> {
  const { allowForcedRefresh, consumerDriven } = options;
  const startEpoch = state.authEpoch;
  const existing = state.inFlightCheck;
  if (existing !== undefined && existing.epoch === startEpoch) {
    return _coalesceExistingCheck({ existing, startEpoch, ...options });
  }
  JobSessionLifecycleHelpers.clearRecoveryTimer(state);
  let check!: InFlightCheck;
  const promise = JobSessionStateHelpers.executeVerification({
    runtime,
    startEpoch,
    allowForcedRefresh,
    isForcedRefreshRequested: () => {
      return (
        check.requestedExplicitRefresh ||
        (check.requestedConsumerRefresh && state.activeListeners.size > 0)
      );
    },
  }).finally(() => {
    if (state.inFlightCheck?.promise === promise) {
      state.inFlightCheck = undefined;
    }
    _syncTimer();
  });
  check = {
    epoch: startEpoch,
    allowForcedRefresh,
    consumerDriven,
    requestedConsumerRefresh: allowForcedRefresh && consumerDriven,
    requestedExplicitRefresh: allowForcedRefresh && !consumerDriven,
    promise,
  };
  state.inFlightCheck = check;
  return promise;
}

function _subscribe(
  listener: () => void,
  options?: Readonly<{ passive?: boolean }>,
): () => void {
  const passive = options?.passive === true;
  const entry: SessionListenerEntry = { listener, passive };
  state.listeners.add(entry);
  if (!passive) {
    state.activeListeners.add(entry);
    _syncListeners();
    if (
      !state.inTransition &&
      state.rootUserId !== undefined &&
      deps.isOnline() &&
      (state.snapshot.state === "suspended" ||
        state.snapshot.state === "checking")
    ) {
      _scheduleDeferredCheck({ allowForcedRefresh: true, consumerOnly: true });
    }
    _syncTimer();
  }
  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    state.listeners.delete(entry);
    if (passive) {
      return;
    }
    state.activeListeners.delete(entry);
    JobSessionLifecycleHelpers.abortConsumerCheckIfIdle(state);
    _syncListeners();
    _syncTimer();
  };
}

function _attachRoot(
  options: Readonly<{ onBootstrapRetry: () => Promise<void> }>,
): () => void {
  const entry: RootBootstrapEntry = {
    onBootstrapRetry: options.onBootstrapRetry,
  };
  state.rootEntries.add(entry);
  _syncListeners();
  _syncTimer();
  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    state.rootEntries.delete(entry);
    if (state.rootEntries.size === 0) {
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
        void _runCoalescedCheck({
          allowForcedRefresh: state.activeListeners.size > 0,
          consumerDriven: false,
        });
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
 * Process-wide ownership and readiness coordinator for background job access.
 *
 * Fed synchronously by `useAuth` and `AuthClient`, and subscribed to by
 * background job clients, hooks, and stores so every request is fenced against
 * the active platform session scope and revision without exposing credentials.
 */
export const JobSession = {
  /** Returns the current frozen, referentially stable session snapshot. */
  getSnapshot: (): JobSessionSnapshot => {
    return state.snapshot;
  },
  /** Subscribes to snapshot changes; `{ passive: true }` skips recovery. */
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
    return _runCoalescedCheck({
      allowForcedRefresh: true,
      consumerDriven: false,
    });
  },
  /** Suspends the active owner when `ticket` matches the current revision. */
  suspend: (ticket: Readonly<JobTicket>): void => {
    JobSessionStateHelpers.suspend(runtime, ticket);
  },
  /** Reports whether `scope` and `revision` still match the active ticket. */
  isCurrent: (scope: Readonly<JobScope>, revision: number): boolean => {
    return JobSessionStateHelpers.isCurrent(state, scope, revision);
  },
  /** Reports whether a manual sign-in or sign-out transition is in flight. */
  isTransitioning: (): boolean => {
    return state.inTransition;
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
