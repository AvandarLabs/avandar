import {
  fetchValidatedHostSnapshot,
  invokeHostPartRetry,
  loadDefaultDesktopRoot,
  loadDefaultHandshakeRecovery,
  loadDesktopFrameRuntime,
  markDesktopPlatform,
  renderDesktopFrameChild,
  safeCallUnlisten,
  subscribeToValidatedHostEvents,
} from "./desktopHostRuntime";
import {
  applyHostSnapshot,
  getHandshakeDiagnosticCodeFromError,
  getPartErrorCodesWithoutPart,
  getRetainedPartErrorCodesFromSnapshot,
  getSafeDiagnosticCodeFromError,
  makeReconcilerFromSnapshot,
  reconcileHostEvent,
} from "./hostEventReconciler";
import type { StartDesktopOptions } from "./desktopHostRuntime";
import type {
  DesktopDiagnosticCode,
  HostReconcilerState,
} from "./hostEventReconciler";
import type {
  HostEvent,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { Root } from "react-dom/client";

export type { StartDesktopOptions } from "./desktopHostRuntime";

type DesktopSession = {
  disposed: boolean;
  isHandshaking: boolean;
  unlisten?: () => unknown;
  reactRoot?: Root;
  reconciler?: HostReconcilerState;
  pendingEvents: HostEvent[];
  partErrorCodes: Partial<Record<Part, DesktopDiagnosticCode>>;
  isResnapshotting: boolean;
  hasPendingResnapshot: boolean;
  resnapshotRetryCount: number;
  resnapshotTimer?: ReturnType<typeof setTimeout>;
  renderStart?: () => void;
};

type ResnapshotOutcome = "settled" | "immediate" | "backoff";

const MAX_BUFFERED_EVENTS = 64;
const MAX_RESNAPSHOT_RETRIES = 3;
const RESNAPSHOT_BACKOFF_MS = 10;

let _activeCleanup: (() => void) | undefined;

function _clearResnapshotTimer(session: DesktopSession): void {
  if (session.resnapshotTimer !== undefined) {
    clearTimeout(session.resnapshotTimer);
    session.resnapshotTimer = undefined;
  }
}

function _resetTransportState(session: DesktopSession): void {
  safeCallUnlisten(session.unlisten);
  session.unlisten = undefined;
  _clearResnapshotTimer(session);
  session.reconciler = undefined;
  session.pendingEvents.length = 0;
  session.isResnapshotting = false;
  session.hasPendingResnapshot = false;
  session.resnapshotRetryCount = 0;
  session.partErrorCodes = {};
  session.renderStart = undefined;
}

function _bufferEvent(options: {
  pendingEvents: HostEvent[];
  event: HostEvent;
}): void {
  if (options.pendingEvents.length >= MAX_BUFFERED_EVENTS) {
    options.pendingEvents.shift();
  }
  options.pendingEvents.push(options.event);
}

function _scheduleResnapshotRetry(session: DesktopSession): void {
  if (
    session.disposed ||
    !session.reconciler ||
    session.reconciler.resnapshotTargetSeq === null ||
    session.resnapshotTimer !== undefined
  ) {
    return;
  }
  const attempt = Math.max(session.resnapshotRetryCount, 1);
  session.resnapshotTimer = setTimeout(() => {
    session.resnapshotTimer = undefined;
    if (!session.disposed) {
      void _runResnapshot(session);
    }
  }, RESNAPSHOT_BACKOFF_MS * attempt);
}

async function _attemptResnapshotFetch(
  session: DesktopSession,
): Promise<ResnapshotOutcome> {
  if (!session.reconciler) {
    return "settled";
  }
  try {
    const previousLastSeq = session.reconciler.lastSeq;
    const freshSnapshot = await fetchValidatedHostSnapshot();
    if (session.disposed || !session.reconciler) {
      return "settled";
    }
    const result = applyHostSnapshot({
      state: session.reconciler,
      snapshot: freshSnapshot,
    });
    session.reconciler = result.state;
    session.partErrorCodes = getRetainedPartErrorCodesFromSnapshot({
      partErrorCodes: session.partErrorCodes,
      snapshot: result.state.snapshot,
    });
    session.renderStart?.();
    if (!result.needsResnapshot) {
      session.resnapshotRetryCount = 0;
      return "settled";
    }
    if (result.state.lastSeq > previousLastSeq) {
      session.resnapshotRetryCount = 0;
      return "immediate";
    }
  } catch {
    // Fall through to bounded backoff retry below.
  }
  session.resnapshotRetryCount += 1;
  return session.resnapshotRetryCount <= MAX_RESNAPSHOT_RETRIES
    ? "backoff"
    : "settled";
}

async function _runResnapshot(session: DesktopSession): Promise<void> {
  if (session.disposed || session.isResnapshotting || !session.reconciler) {
    return;
  }
  _clearResnapshotTimer(session);
  session.isResnapshotting = true;
  session.hasPendingResnapshot = false;
  let outcome: ResnapshotOutcome = "settled";
  try {
    outcome = await _attemptResnapshotFetch(session);
  } finally {
    session.isResnapshotting = false;
  }
  if (session.disposed || !session.reconciler) {
    return;
  }
  if (session.reconciler.resnapshotTargetSeq === null) {
    session.hasPendingResnapshot = false;
    return;
  }
  const retryPending =
    session.hasPendingResnapshot &&
    session.resnapshotRetryCount <= MAX_RESNAPSHOT_RETRIES;
  if (outcome === "immediate" || retryPending) {
    void _runResnapshot(session);
  } else if (outcome === "backoff") {
    _scheduleResnapshotRetry(session);
  }
}

function _processHostEvent(options: {
  session: DesktopSession;
  event: HostEvent;
}): void {
  const { session, event } = options;
  if (session.disposed) {
    return;
  }
  if (!session.reconciler) {
    _bufferEvent({ pendingEvents: session.pendingEvents, event });
    return;
  }
  const reconciled = reconcileHostEvent({ state: session.reconciler, event });
  session.reconciler = reconciled.state;

  if (reconciled.action === "apply") {
    session.partErrorCodes = getRetainedPartErrorCodesFromSnapshot({
      partErrorCodes: session.partErrorCodes,
      snapshot: reconciled.state.snapshot,
    });
    session.renderStart?.();
    return;
  }
  if (reconciled.action === "resnapshot") {
    if (session.isResnapshotting) {
      session.hasPendingResnapshot = true;
      return;
    }
    if (session.resnapshotTimer === undefined) {
      session.resnapshotRetryCount = 0;
      void _runResnapshot(session);
    }
  }
}

async function _retryPart(options: {
  session: DesktopSession;
  part: Part;
}): Promise<void> {
  const { session, part } = options;
  if (session.disposed) {
    return;
  }
  try {
    await invokeHostPartRetry(part);
    if (session.disposed) {
      return;
    }
    session.partErrorCodes = getPartErrorCodesWithoutPart({
      partErrorCodes: session.partErrorCodes,
      part,
    });
    session.renderStart?.();
  } catch (error) {
    if (
      session.disposed ||
      session.reconciler?.snapshot.parts[part] !== "failed"
    ) {
      return;
    }
    const code = getSafeDiagnosticCodeFromError({
      error,
      fallback: "retry_failed",
    });
    session.partErrorCodes = { ...session.partErrorCodes, [part]: code };
    session.renderStart?.();
  }
}

async function _mountDesktopStart(options: {
  session: DesktopSession;
  initialSnapshot: HostSnapshot;
  loadDesktopRoot: () => Promise<typeof import("./DesktopRoot")>;
}): Promise<void> {
  const { session, initialSnapshot, loadDesktopRoot } = options;
  const [runtime, { DesktopRoot }] = await Promise.all([
    loadDesktopFrameRuntime(),
    loadDesktopRoot(),
  ]);
  if (session.disposed) {
    return;
  }
  session.reconciler = makeReconcilerFromSnapshot(initialSnapshot);
  const onRetryPart = (part: Part): Promise<void> => {
    return _retryPart({ session, part });
  };
  const renderRoot = (): void => {
    if (session.disposed || !session.reconciler) {
      return;
    }
    session.reactRoot = renderDesktopFrameChild({
      existingRoot: session.reactRoot,
      runtime,
      child: runtime.createElement(DesktopRoot, {
        snapshot: session.reconciler.snapshot,
        retry: onRetryPart,
        partErrorCodes: session.partErrorCodes,
      }),
    });
  };
  session.pendingEvents.splice(0).forEach((event) => {
    _processHostEvent({ session, event });
  });
  session.renderStart = renderRoot;
  renderRoot();
}

async function _mountHandshakeRecovery(options: {
  session: DesktopSession;
  error: unknown;
  bootOptions?: StartDesktopOptions;
}): Promise<void> {
  const { session, error, bootOptions } = options;
  const diagnosticCode = getHandshakeDiagnosticCodeFromError(error);
  const loadRecovery =
    bootOptions?.loadHandshakeRecovery ?? loadDefaultHandshakeRecovery;
  const [runtime, { DesktopHandshakeRecovery }] = await Promise.all([
    loadDesktopFrameRuntime(),
    loadRecovery(),
  ]);
  if (session.disposed) {
    return;
  }
  const onRetryHandshake = (): Promise<void> => {
    return _runHandshakeAttempt({ session, options: bootOptions });
  };
  session.reactRoot = renderDesktopFrameChild({
    existingRoot: session.reactRoot,
    runtime,
    child: runtime.createElement(DesktopHandshakeRecovery, {
      diagnosticCode,
      onRetry: onRetryHandshake,
    }),
  });
}

async function _runHandshakeAttempt(params: {
  session: DesktopSession;
  options?: StartDesktopOptions;
}): Promise<void> {
  const { session, options } = params;
  if (session.disposed || session.isHandshaking) {
    return;
  }
  session.isHandshaking = true;
  _resetTransportState(session);

  try {
    const unlisten = await subscribeToValidatedHostEvents((event) => {
      _processHostEvent({ session, event });
    });
    if (session.disposed) {
      safeCallUnlisten(unlisten);
      return;
    }
    session.unlisten = unlisten;
    const initialSnapshot = await fetchValidatedHostSnapshot();
    if (session.disposed) {
      return;
    }
    await _mountDesktopStart({
      session,
      initialSnapshot,
      loadDesktopRoot: options?.loadDesktopRoot ?? loadDefaultDesktopRoot,
    });
  } catch (error) {
    if (session.disposed) {
      return;
    }
    _resetTransportState(session);
    await _mountHandshakeRecovery({ session, error, bootOptions: options });
  } finally {
    session.isHandshaking = false;
  }
}

function _makeDesktopSession(): DesktopSession {
  const session: DesktopSession = {
    disposed: false,
    isHandshaking: false,
    pendingEvents: [],
    partErrorCodes: {},
    isResnapshotting: false,
    hasPendingResnapshot: false,
    resnapshotRetryCount: 0,
  };
  _activeCleanup = () => {
    session.disposed = true;
    _resetTransportState(session);
    session.reactRoot?.unmount();
    session.reactRoot = undefined;
  };
  return session;
}

/**
 * Unmounts the active desktop UI root and unsubscribes from host IPC events.
 * Called automatically before restarting a session or during test teardown.
 */
export function stopDesktop(): void {
  const cleanup = _activeCleanup;
  _activeCleanup = undefined;
  cleanup?.();
}

/**
 * Boots the local desktop window before importing application UI.
 *
 * Sets the desktop platform marker synchronously, subscribes to ordered host
 * events before requesting `host_snapshot`, validates the snapshot against
 * `HostContracts`, and dynamically imports the desktop start shell only after
 * validation succeeds. Handshake failures stay in local recovery.
 */
export async function startDesktop(
  options?: StartDesktopOptions,
): Promise<void> {
  markDesktopPlatform();
  stopDesktop();
  const session = _makeDesktopSession();
  await _runHandshakeAttempt({ session, options });
}
