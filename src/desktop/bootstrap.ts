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
  deferGapEventAndResnapshot,
  resetDesktopResnapshotState,
} from "./desktopResnapshot";
import {
  getCloseReplyFailureFromError,
  getHandshakeFailureFromError,
  getPartRetryFailureFromError,
  getPartRetryStatesWithoutPart,
  getRetainedPartRetryStatesFromSnapshot,
  isPartRetryable,
  makeReconcilerFromSnapshot,
  reconcileHostEvent,
} from "./hostEventReconciler";
import type { StartDesktopOptions } from "./desktopHostRuntime";
import type { DesktopResnapshotSession } from "./desktopResnapshot";
import type {
  HostCloseReplyRequest,
  HostEvent,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { Root } from "react-dom/client";

export type { StartDesktopOptions } from "./desktopHostRuntime";

type DesktopSession = DesktopResnapshotSession & {
  isHandshaking: boolean;
  unlisten?: () => unknown;
  reactRoot?: Root;
  pendingEvents: HostEvent[];
};

const MAX_BUFFERED_EVENTS = 64;

let _activeCleanup: (() => void) | undefined;

function _resetTransportState(session: DesktopSession): void {
  safeCallUnlisten(session.unlisten);
  session.unlisten = undefined;
  session.pendingEvents.length = 0;
  resetDesktopResnapshotState(session);
}

function _applyReconciledEvent(options: {
  session: DesktopSession;
  event: HostEvent;
  snapshot: HostSnapshot;
}): void {
  const { session, event, snapshot } = options;
  if (event.kind === "close") {
    session.pendingClose = event.payload;
    session.hasCloseReplyError = false;
  } else if (event.kind === "menu" && event.payload.action === "about") {
    dispatchDesktopAboutEvent();
  }
  if (event.kind === "parts") {
    session.partRetryStates = {};
    syncDesktopPartDiagnosticsFromSnapshot(snapshot);
  } else {
    session.partRetryStates = getRetainedPartRetryStatesFromSnapshot({
      partRetryStates: session.partRetryStates,
      snapshot,
    });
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
  const reconciled = reconcileHostEvent({ state: session.reconciler, event });
  session.reconciler = reconciled.state;
  if (reconciled.action === "apply") {
    _applyReconciledEvent({
      session,
      event,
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
  startSeq: number;
  error: unknown;
}): void {
  const { session, part, startSeq, error } = options;
  if (
    session.disposed ||
    !session.reconciler ||
    session.reconciler.snapshot.parts[part] !== "failed" ||
    session.reconciler.lastSeq !== startSeq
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
  if (session.disposed || !session.reconciler) {
    return;
  }
  const isAllowed = isPartRetryable({
    snapshot: session.reconciler.snapshot,
    part,
    retryState: session.partRetryStates[part],
  });
  if (!isAllowed) {
    return;
  }
  const startSeq = session.reconciler.lastSeq;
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
    _recordRetryFailure({ session, part, startSeq, error });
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
    if (session.pendingClose?.id === reply.id) {
      session.pendingClose = undefined;
      session.hasCloseReplyError = false;
      session.renderStart?.();
    }
  };
  session.hasCloseReplyError = false;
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
    disposed: false,
    isHandshaking: false,
    pendingEvents: [],
    hasCloseReplyError: false,
    hasDeferredGapAbout: false,
    partRetryStates: {},
    isResnapshotting: false,
    hasPendingResnapshot: false,
    resnapshotRetryCount: 0,
    onDeferredAbout: dispatchDesktopAboutEvent,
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
