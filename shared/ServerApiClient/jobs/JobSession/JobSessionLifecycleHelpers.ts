import type {
  JobScope,
  JobSessionDeps,
  JobSessionSnapshot,
} from "$/ServerApiClient/jobs/JobSession/JobSession.types.ts";

const RECOVERY_INTERVAL_MS = 30_000;

/** Registered `JobSession` listener entry distinguishing passive hooks. */
export type SessionListenerEntry = Readonly<{
  listener: () => void;
  passive: boolean;
}>;

/**
 * Origin of a requested ownership check.
 *
 * - `explicit`: an auth event or caller asked for the check directly.
 * - `consumerDriven`: the check exists only because an active consumer is
 *   waiting, so it may be aborted once no active consumer remains.
 */
export type SessionCheckOptions = {
  explicit: boolean;
  consumerDriven: boolean;
};

/** Active coalesced verification flight scoped to one `authEpoch`. */
export type InFlightCheck = {
  epoch: number;
  explicit: boolean;
  consumerDriven: boolean;
  inForcedRefresh: boolean;
  skippedForcedRefresh: boolean;
  promise: Promise<void>;
};

/** Attached root bootstrap entry tracked for order-safe detach. */
export type RootBootstrapEntry = {
  onBootstrapRetry: () => Promise<void>;
};

/**
 * Internal singleton state shared by `JobSession`, `JobSessionStateHelpers`,
 * `JobSessionCommitHelpers`, and `JobSessionLifecycleHelpers`.
 */
export type MutableSessionState = {
  snapshot: JobSessionSnapshot;
  listeners: Set<SessionListenerEntry>;
  activeListeners: Set<SessionListenerEntry>;
  rootUserId: string | undefined;
  inTransition: boolean;
  needsFreshGeneration: boolean;
  requiresForcedRefresh: boolean;
  localGeneration: number;
  revision: number;
  authEpoch: number;
  rootEntries: Set<RootBootstrapEntry>;
  rootBootstrapPending: boolean;
  inFlightCheck: InFlightCheck | undefined;
  activeCheckController: AbortController | undefined;
  recoveryTimer: ReturnType<typeof setTimeout> | undefined;
  attachedEventTarget: EventTarget | undefined;
  markerObserver: MutationObserver | undefined;
};

function _createInitialState(): MutableSessionState {
  return {
    snapshot: Object.freeze({ state: "checking", revision: 0 }),
    listeners: new Set(),
    activeListeners: new Set(),
    rootUserId: undefined,
    inTransition: false,
    needsFreshGeneration: false,
    requiresForcedRefresh: false,
    localGeneration: 0,
    revision: 0,
    authEpoch: 0,
    rootEntries: new Set(),
    rootBootstrapPending: false,
    inFlightCheck: undefined,
    activeCheckController: undefined,
    recoveryTimer: undefined,
    attachedEventTarget: undefined,
    markerObserver: undefined,
  };
}

function _getBootstrapRetry(
  state: Readonly<MutableSessionState>,
): (() => Promise<void>) | undefined {
  return Array.from(state.rootEntries).at(-1)?.onBootstrapRetry;
}

function _abortActiveCheck(state: MutableSessionState): void {
  const controller = state.activeCheckController;
  state.activeCheckController = undefined;
  controller?.abort();
}

function _clearRecoveryTimer(state: MutableSessionState): void {
  if (state.recoveryTimer !== undefined) {
    clearTimeout(state.recoveryTimer);
    state.recoveryTimer = undefined;
  }
}

function _disconnectMarkerObserver(state: MutableSessionState): void {
  if (state.markerObserver !== undefined) {
    state.markerObserver.disconnect();
    state.markerObserver = undefined;
  }
}

function _shouldRunRecoveryTimer(options: {
  state: Readonly<MutableSessionState>;
  deps: Readonly<JobSessionDeps>;
}): boolean {
  const { state, deps } = options;
  if (!deps.isOnline() || state.inTransition) {
    return false;
  }
  if (state.rootBootstrapPending && state.rootEntries.size > 0) {
    return true;
  }
  return (
    state.activeListeners.size > 0 &&
    state.rootUserId !== undefined &&
    (state.snapshot.state === "suspended" ||
      state.snapshot.state === "checking")
  );
}

function _syncRecoveryTimer(
  options: Readonly<{
    state: MutableSessionState;
    deps: Readonly<JobSessionDeps>;
    onRecoveryTick: () => void;
  }>,
): void {
  const { state, deps, onRecoveryTick } = options;
  if (!_shouldRunRecoveryTimer({ state, deps })) {
    _clearRecoveryTimer(state);
    return;
  }
  if (state.recoveryTimer !== undefined || state.inFlightCheck !== undefined) {
    return;
  }
  state.recoveryTimer = setTimeout(() => {
    state.recoveryTimer = undefined;
    if (_shouldRunRecoveryTimer({ state, deps })) {
      onRecoveryTick();
    }
  }, RECOVERY_INTERVAL_MS);
}

function _syncWindowListeners(
  options: Readonly<{
    state: MutableSessionState;
    deps: Readonly<JobSessionDeps>;
    onOnline: () => void;
    onOffline: () => void;
  }>,
): void {
  const { state, deps, onOnline, onOffline } = options;
  const needsListeners =
    state.rootEntries.size > 0 || state.activeListeners.size > 0;
  const target = deps.eventTarget;
  if (!needsListeners || target === undefined) {
    if (state.attachedEventTarget !== undefined) {
      state.attachedEventTarget.removeEventListener("online", onOnline);
      state.attachedEventTarget.removeEventListener("offline", onOffline);
      state.attachedEventTarget = undefined;
    }
    if (!needsListeners) {
      if (!state.inFlightCheck?.explicit) {
        state.inFlightCheck = undefined;
        _abortActiveCheck(state);
      }
      _clearRecoveryTimer(state);
      _disconnectMarkerObserver(state);
    }
    return;
  }
  if (state.attachedEventTarget === target) {
    return;
  }
  if (state.attachedEventTarget !== undefined) {
    state.attachedEventTarget.removeEventListener("online", onOnline);
    state.attachedEventTarget.removeEventListener("offline", onOffline);
  }
  target.addEventListener("online", onOnline);
  target.addEventListener("offline", onOffline);
  state.attachedEventTarget = target;
}

function _observeDelayedDesktopMarker(
  options: Readonly<{
    state: MutableSessionState;
    deps: Readonly<JobSessionDeps>;
    onReady: () => void;
  }>,
): void {
  const { state, deps, onReady } = options;
  if (
    state.markerObserver !== undefined ||
    !deps.isDesktopHost() ||
    deps.isDesktop()
  ) {
    return;
  }
  const rootElement = (
    globalThis as { document?: { documentElement?: Element } }
  ).document?.documentElement;
  if (rootElement === undefined || typeof MutationObserver === "undefined") {
    return;
  }
  const observer = new MutationObserver(() => {
    if (deps.isDesktop()) {
      _disconnectMarkerObserver(state);
      onReady();
    }
  });
  observer.observe(rootElement, {
    attributes: true,
    attributeFilter: ["data-ava-platform"],
  });
  state.markerObserver = observer;
}

function _abortConsumerCheckIfIdle(state: MutableSessionState): void {
  const flight = state.inFlightCheck;
  if (
    state.activeListeners.size === 0 &&
    flight !== undefined &&
    !flight.explicit &&
    flight.consumerDriven
  ) {
    state.inFlightCheck = undefined;
    _abortActiveCheck(state);
  }
}

function _applyOnlineEvent(
  options: Readonly<{
    state: MutableSessionState;
    deps: Readonly<JobSessionDeps>;
    onCheck: (checkOptions: SessionCheckOptions) => void;
  }>,
): void {
  const { state, deps, onCheck } = options;
  if (!deps.isOnline() || state.inTransition) {
    return;
  }
  _clearRecoveryTimer(state);
  const hasActive = state.activeListeners.size > 0;
  if (state.rootBootstrapPending) {
    onCheck({ explicit: false, consumerDriven: false });
    return;
  }
  if (state.rootUserId === undefined || state.snapshot.state === "ready") {
    return;
  }
  if (state.snapshot.state === "suspended" && state.requiresForcedRefresh) {
    if (hasActive) {
      onCheck({ explicit: false, consumerDriven: true });
    }
    return;
  }
  onCheck({
    explicit: false,
    consumerDriven: hasActive && state.rootEntries.size === 0,
  });
}

function _applyOfflineEvent(
  options: Readonly<{
    state: MutableSessionState;
    notify: () => void;
  }>,
): void {
  const { state, notify } = options;
  _clearRecoveryTimer(state);
  const current = state.snapshot;
  if (
    current.scope === undefined ||
    (current.state !== "ready" && current.state !== "suspended")
  ) {
    return;
  }
  state.authEpoch += 1;
  _abortActiveCheck(state);
  state.revision += 1;
  state.snapshot = Object.freeze({
    scope: current.scope,
    state: "suspended",
    revision: state.revision,
  });
  notify();
}

function _suspendMatchingOwner(
  options: Readonly<{
    currentScope: JobScope | undefined;
    expectedUserId: string;
    onSuspend: (scope: JobScope) => void;
    onKeepChecking: () => void;
  }>,
): void {
  const { currentScope, expectedUserId, onSuspend, onKeepChecking } = options;
  if (currentScope !== undefined && currentScope.userId === expectedUserId) {
    onSuspend(currentScope);
    return;
  }
  onKeepChecking();
}

/**
 * Timer, event-listener, and desktop marker lifecycle helpers used by
 * `JobSession`, `JobSessionStateHelpers`, `JobSessionCommitHelpers`, and
 * `JobSessionVerifyHelpers` to keep recovery bounded to a single active timer
 * and clean up completely on teardown.
 */
export const JobSessionLifecycleHelpers = {
  /** Builds a fresh initial `MutableSessionState` container. */
  createInitialState: _createInitialState,
  /** Returns the most recently attached root bootstrap retry callback. */
  getBootstrapRetry: _getBootstrapRetry,
  /** Aborts any active platform wait or desktop IPC verification flight. */
  abortActiveCheck: _abortActiveCheck,
  /** Aborts a consumer-driven check when no active consumers remain. */
  abortConsumerCheckIfIdle: _abortConsumerCheckIfIdle,
  /** Clears the shared recovery timer if one is currently scheduled. */
  clearRecoveryTimer: _clearRecoveryTimer,
  /** Clears recovery timer and invokes `onCheck` if eligible on `online`. */
  applyOnlineEvent: _applyOnlineEvent,
  /** Suspends an active or suspended owner synchronously on `offline`. */
  applyOfflineEvent: _applyOfflineEvent,
  /** Disconnects the delayed desktop marker `MutationObserver` if active. */
  disconnectMarkerObserver: _disconnectMarkerObserver,
  /** Schedules or cancels the single 30 s recovery timer from current state. */
  syncRecoveryTimer: _syncRecoveryTimer,
  /** Attaches or detaches `online`/`offline` listeners on the host target. */
  syncWindowListeners: _syncWindowListeners,
  /** Watches for a late desktop marker during pending root bootstrap. */
  observeDelayedDesktopMarker: _observeDelayedDesktopMarker,
  /** Suspends an existing matching scope or stays checking when none exists. */
  suspendMatchingOwner: _suspendMatchingOwner,
};
