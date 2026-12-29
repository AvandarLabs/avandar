/**
 * Desktop boot orchestration: marks the platform synchronously, subscribes to
 * ordered host events before fetching and validating `host_snapshot`, records
 * redacted internal diagnostics, and mounts `DesktopRoot` or local recovery.
 */

import {
  dispatchDesktopAboutEvent,
  resetDesktopAboutEvents,
} from "./desktopAboutEvents";
import {
  clearDesktopHandshakeDiagnostic,
  recordDesktopCloseDiagnostic,
  recordDesktopHandshakeDiagnostic,
  recordDesktopPartRetryDiagnostic,
  resetDesktopDiagnostics,
  syncDesktopPartDiagnosticsFromSnapshot,
} from "./desktopDiagnostics";
import {
  getCloseReplyFailureFromError,
  getHandshakeFailureFromError,
  getPartRetryFailureFromError,
} from "./desktopErrorClassification";
import {
  fetchValidatedHostSnapshot,
  invokeHostCloseReply,
  invokeHostPartRetry,
  invokeHostSetMenu,
  loadDefaultDesktopRoot,
  loadDefaultHandshakeRecovery,
  loadDesktopFrameRuntime,
  markDesktopPlatform,
  renderDesktopFrameChild,
  safeCallUnlisten,
  subscribeToValidatedHostEvents,
} from "./desktopHostRuntime";
import {
  applyClosePayloadToSession,
  deferGapEventAndResnapshot,
  makeInitialResnapshotSession,
  resetDesktopResnapshotState,
} from "./desktopResnapshot";
import {
  getPartRetryStatesWithoutPart,
  isPartRetryable,
  makeReconcilerFromSnapshot,
  reconcileHostEvent,
  reconcilePartRetryStates,
} from "./hostEventReconciler";
import type {
  HostCloseReplyRequest,
  HostEvent,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { StartDesktopOptions } from "./desktopHostRuntime";
import type { DesktopResnapshotSession } from "./desktopResnapshot";
import type { Root } from "react-dom/client";

export type { StartDesktopOptions } from "./desktopHostRuntime";

type DesktopSession = DesktopResnapshotSession & {
  isHandshaking: boolean;
  unlisten?: () => unknown;
  reactRoot?: Root;
  pendingEvents: HostEvent[];
  retryingParts: Set<Part>;
};

const MAX_BUFFERED_EVENTS = 64;

let _activeCleanup: (() => void) | undefined;

function _resetTransportState(session: DesktopSession): void {
  safeCallUnlisten(session.unlisten);
  session.unlisten = undefined;
  session.pendingEvents.length = 0;
  session.retryingParts.clear();
  resetDesktopResnapshotState(session);
}

function _applyReconciledEvent(options: {
  session: DesktopSession;
  event: HostEvent;
  previousSnapshot: HostSnapshot;
  snapshot: HostSnapshot;
}): void {
  const { session, event, previousSnapshot, snapshot } = options;
  if (event.kind === "close") {
    applyClosePayloadToSession({ session, payload: event.payload });
  } else if (event.kind === "menu" && event.payload.action === "about") {
    dispatchDesktopAboutEvent();
  }
  session.partRetryStates = reconcilePartRetryStates({
    partRetryStates: session.partRetryStates,
    previousSnapshot,
    nextSnapshot: snapshot,
  });
  if (event.kind === "parts") {
    syncDesktopPartDiagnosticsFromSnapshot(snapshot);
  }
  session.renderStart?.();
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
    if (session.pendingEvents.length >= MAX_BUFFERED_EVENTS) {
      session.pendingEvents.shift();
    }
    session.pendingEvents.push(event);
    return;
  }
  const previousSnapshot = session.reconciler.snapshot;
  const reconciled = reconcileHostEvent({ state: session.reconciler, event });
  session.reconciler = reconciled.state;
  if (reconciled.action === "apply") {
    _applyReconciledEvent({
      session,
      event,
      previousSnapshot,
      snapshot: reconciled.state.snapshot,
    });
    return;
  }
  if (reconciled.action === "resnapshot") {
    deferGapEventAndResnapshot({ session, event });
  }
}

function _recordRetryFailure(options: {
  session: DesktopSession;
  part: Part;
  startPartVersion: number;
  error: unknown;
}): void {
  const { session, part, startPartVersion, error } = options;
  if (
    session.disposed ||
    !session.reconciler ||
    session.reconciler.snapshot.parts[part] !== "failed" ||
    session.reconciler.partVersions[part] !== startPartVersion
  ) {
    return;
  }
  const failure = getPartRetryFailureFromError(error);
  recordDesktopPartRetryDiagnostic({
    part,
    code: failure.code,
    retryable: failure.retryable,
  });
  session.partRetryStates = {
    ...session.partRetryStates,
    [part]: { retryable: failure.retryable, hasFailedAttempt: true },
  };
  session.renderStart?.();
}

async function _retryPart(options: {
  session: DesktopSession;
  part: Part;
}): Promise<void> {
  const { session, part } = options;
  const reconciler = session.reconciler;
  if (session.disposed || !reconciler || session.retryingParts.has(part)) {
    return;
  }
  const retryState = session.partRetryStates[part];
  if (!isPartRetryable({ snapshot: reconciler.snapshot, part, retryState })) {
    return;
  }
  const startPartVersion = reconciler.partVersions[part];
  session.retryingParts.add(part);
  try {
    await invokeHostPartRetry(part);
    if (session.disposed) {
      return;
    }
    session.partRetryStates = getPartRetryStatesWithoutPart({
      partRetryStates: session.partRetryStates,
      part,
    });
    session.renderStart?.();
  } catch (error) {
    _recordRetryFailure({ session, part, startPartVersion, error });
  } finally {
    session.retryingParts.delete(part);
  }
}

async function _replyClose(options: {
  session: DesktopSession;
  reply: HostCloseReplyRequest;
}): Promise<void> {
  const { session, reply } = options;
  if (session.disposed) {
    return;
  }
  const clearIfMatching = () => {
    session.settledCloseIds.add(reply.id);
    if (session.deferredGapClose?.id === reply.id) {
      session.deferredGapClose = undefined;
    }
    if (session.pendingClose?.id === reply.id) {
      session.pendingClose = undefined;
      session.hasCloseReplyError = false;
      session.renderStart?.();
    }
  };
  if (session.hasCloseReplyError) {
    session.hasCloseReplyError = false;
    session.renderStart?.();
  }
  try {
    await invokeHostCloseReply(reply);
    if (!session.disposed) {
      clearIfMatching();
    }
  } catch (error) {
    if (session.disposed) {
      return;
    }
    const failure = getCloseReplyFailureFromError(error);
    recordDesktopCloseDiagnostic(failure);
    if (failure.code === "close_reply_unknown") {
      clearIfMatching();
      return;
    }
    if (session.pendingClose?.id === reply.id) {
      session.hasCloseReplyError = true;
      session.renderStart?.();
    }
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
  clearDesktopHandshakeDiagnostic();
  syncDesktopPartDiagnosticsFromSnapshot(initialSnapshot);
  session.reconciler = makeReconcilerFromSnapshot(initialSnapshot);
  const renderRoot = (): void => {
    if (session.disposed || !session.reconciler) {
      return;
    }
    session.reactRoot = renderDesktopFrameChild({
      existingRoot: session.reactRoot,
      runtime,
      child: runtime.createElement(DesktopRoot, {
        snapshot: session.reconciler.snapshot,
        retry: (part: Part) => {
          return _retryPart({ session, part });
        },
        partRetryStates: session.partRetryStates,
        pendingClose: session.pendingClose,
        hasCloseReplyError: session.hasCloseReplyError,
        onReplyClose: (reply: HostCloseReplyRequest) => {
          return _replyClose({ session, reply });
        },
        syncMenu: invokeHostSetMenu,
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
  const failure = getHandshakeFailureFromError(error);
  recordDesktopHandshakeDiagnostic({
    code: failure.code,
    retryable: failure.retryable,
  });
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
      failureReason: failure.reason,
      canRetry: failure.retryable,
      onRetry: failure.retryable ? onRetryHandshake : undefined,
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
    ...makeInitialResnapshotSession(dispatchDesktopAboutEvent),
    isHandshaking: false,
    pendingEvents: [],
    retryingParts: new Set(),
  };
  _activeCleanup = () => {
    session.disposed = true;
    _resetTransportState(session);
    resetDesktopAboutEvents();
    resetDesktopDiagnostics();
    session.reactRoot?.unmount();
    session.reactRoot = undefined;
  };
  return session;
}

/** Unmounts the active desktop root and unsubscribes from host events. */
export function stopDesktop(): void {
  const cleanup = _activeCleanup;
  _activeCleanup = undefined;
  cleanup?.();
}

/**
 * Boots the local desktop window before importing application UI, marking the
 * platform synchronously, subscribing before `host_snapshot`, and keeping
 * handshake failures in local recovery.
 */
export async function startDesktop(
  options?: StartDesktopOptions,
): Promise<void> {
  markDesktopPlatform();
  stopDesktop();
  const session = _makeDesktopSession();
  await _runHandshakeAttempt({ session, options });
}
