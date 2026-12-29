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
      void _runCoalescedCheck({
        explicit: false,
        consumerDriven:
          state.activeListeners.size > 0 && !state.rootBootstrapPending,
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

function _scheduleDeferredCheck(consumerOnly: boolean): void {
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
    if (
      !hasActive &&
      state.snapshot.state === "suspended" &&
      state.requiresForcedRefresh
    ) {
      return;
    }
    void _runCoalescedCheck({
      explicit: false,
      consumerDriven:
        consumerOnly || (hasActive && state.rootEntries.size === 0),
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
  explicit: boolean;
  consumerDriven: boolean;
}): Promise<void> {
  const { existing, startEpoch, explicit, consumerDriven } = options;
  const wasExplicit = existing.explicit;
  if (explicit) {
    existing.explicit = true;
    existing.consumerDriven = false;
  } else if (!consumerDriven && !existing.inForcedRefresh) {
    existing.consumerDriven = false;
  }
  if (
    (wasExplicit && !existing.skippedForcedRefresh) ||
    (!explicit && state.activeListeners.size === 0)
  ) {
    return existing.promise;
  }
  return existing.promise.then(() => {
    const canFollowUp = explicit || state.activeListeners.size > 0;
    if (
      existing.skippedForcedRefresh &&
      canFollowUp &&
      state.authEpoch === startEpoch &&
      state.snapshot.state === "suspended" &&
      state.requiresForcedRefresh
    ) {
      return _runCoalescedCheck({ explicit, consumerDriven });
    }
    return undefined;
  });
}

function _makeFlightCallbacks(getCheck: () => InFlightCheck): {
  isExplicit: () => boolean;
  canForceRefresh: () => boolean;
  beginForcedRefresh: () => void;
} {
  return {
    isExplicit: () => {
      return getCheck().explicit;
    },
    canForceRefresh: () => {
      const check = getCheck();
      const allowed = check.explicit || state.activeListeners.size > 0;
      if (!allowed) {
        check.skippedForcedRefresh = true;
      }
      return allowed;
    },
    beginForcedRefresh: () => {
      const check = getCheck();
      check.inForcedRefresh = true;
      if (!check.explicit) {
        check.consumerDriven = true;
      }
    },
  };
}

function _runCoalescedCheck(options: {
  explicit: boolean;
  consumerDriven: boolean;
}): Promise<void> {
  const { explicit, consumerDriven } = options;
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
    ..._makeFlightCallbacks(() => {
      return check;
    }),
  }).finally(() => {
    if (state.inFlightCheck?.promise === promise) {
      state.inFlightCheck = undefined;
    }
    _syncTimer();
  });
  check = {
    epoch: startEpoch,
    explicit,
    consumerDriven,
    inForcedRefresh: false,
    skippedForcedRefresh: false,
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
      _scheduleDeferredCheck(true);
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
        void _runCoalescedCheck({ explicit: false, consumerDriven: false });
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
    return _runCoalescedCheck({ explicit: true, consumerDriven: false });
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
