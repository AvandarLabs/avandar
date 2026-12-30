/**
 * Desktop boot orchestration: marks the platform synchronously, subscribes
 * before `host_snapshot`, records diagnostics, and mounts desktop UI.
 */

import {
  dispatchDesktopAboutEvent,
  resetDesktopAboutEvents,
} from "./desktopAboutEvents";
import {
  clearDesktopHandshakeDiagnostic,
  recordDesktopCloseDiagnostic,
  recordDesktopHandshakeDiagnostic,
  resetDesktopDiagnostics,
  syncDesktopPartDiagnosticsFromSnapshot,
} from "./desktopDiagnostics";
import {
  getCloseReplyFailureFromError,
  getHandshakeFailureFromError,
} from "./desktopErrorClassification";
import {
  fetchValidatedHostSnapshot,
  invokeHostCloseReply,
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
  collectPartsEventConfirmableParts,
  refreshDesktopPartStatus,
  retryDesktopPart,
} from "./desktopPartRetry";
import {
  applyClosePayloadToSession,
  deferGapEventAndResnapshot,
  makeInitialResnapshotSession,
  resetDesktopResnapshotState,
} from "./desktopResnapshot";
import {
  clearDeferredStartupIntents,
  clearReconciledStartupIntent,
  flushDeferredStartupIntents,
  makeDeferredStartupIntents,
  recordPreMountStartupIntent,
} from "./desktopStartupIntents";
import {
  makeReconcilerFromSnapshot,
  reconcileHostEvent,
  reconcilePartRetryStates,
  reconcileRetryAttempts,
} from "./hostEventReconciler";
import type {
  HostCloseReplyRequest,
  HostEvent,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { DesktopHandshakeFailure } from "./desktopErrorClassification";
import type {
  DesktopFrameRuntime,
  StartDesktopOptions,
} from "./desktopHostRuntime";
import type { DesktopPartRetrySession } from "./desktopPartRetry";
import type { DeferredStartupIntents } from "./desktopStartupIntents";
import type { Root } from "react-dom/client";

export type { StartDesktopOptions } from "./desktopHostRuntime";

type DesktopSession = DesktopPartRetrySession & {
  isHandshaking: boolean;
  unlisten?: () => unknown;
  reactRoot?: Root;
  pendingEvents: HostEvent[];
  startupIntents: DeferredStartupIntents;
};

const MAX_BUFFERED_EVENTS = 64;

let _activeCleanup: (() => void) | undefined;

function _resetAttemptState(session: DesktopSession): void {
  session.pendingEvents.length = 0;
  session.retryingParts.clear();
  resetDesktopResnapshotState(session);
}

function _resetTransportState(session: DesktopSession): void {
  safeCallUnlisten(session.unlisten);
  session.unlisten = undefined;
  _resetAttemptState(session);
  clearDeferredStartupIntents(session.startupIntents);
}

function _applyReconciledEvent(options: {
  session: DesktopSession;
  event: HostEvent;
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
}): void {
  const { session, event, previousSnapshot, nextSnapshot } = options;
  if (event.kind === "close") {
    applyClosePayloadToSession({ session, payload: event.payload });
  } else if (event.kind === "menu" && event.payload.action === "about") {
    dispatchDesktopAboutEvent();
  }
  if (event.kind === "parts") {
    const confirmableParts = collectPartsEventConfirmableParts({
      session,
      previousSnapshot,
      nextSnapshot,
    });
    session.partRetryStates = reconcileRetryAttempts({
      attemptedRetryParts: session.attemptedRetryParts,
      partRetryStates: reconcilePartRetryStates({
        partRetryStates: session.partRetryStates,
        previousSnapshot,
        nextSnapshot,
      }),
      nextSnapshot,
      confirmableParts,
    });
    syncDesktopPartDiagnosticsFromSnapshot(nextSnapshot);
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
    recordPreMountStartupIntent({ intents: session.startupIntents, event });
    if (session.pendingEvents.length >= MAX_BUFFERED_EVENTS) {
      session.pendingEvents.shift();
    }
    session.pendingEvents.push(event);
    return;
  }
  const previousSnapshot = session.reconciler.snapshot;
  const reconciled = reconcileHostEvent({ state: session.reconciler, event });
  session.reconciler = reconciled.state;
  if (reconciled.action !== "ignore") {
    clearReconciledStartupIntent({ intents: session.startupIntents, event });
  }
  if (reconciled.action === "apply") {
    _applyReconciledEvent({
      session,
      event,
      previousSnapshot,
      nextSnapshot: reconciled.state.snapshot,
    });
  } else if (reconciled.action === "resnapshot") {
    deferGapEventAndResnapshot({ session, event });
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
    } else if (session.pendingClose?.id === reply.id) {
      session.hasCloseReplyError = true;
      session.renderStart?.();
    }
  }
}

function _renderDesktopRoot(options: {
  session: DesktopSession;
  runtime: DesktopFrameRuntime;
  DesktopRoot: (typeof import("./DesktopRoot"))["DesktopRoot"];
}): void {
  const { session, runtime, DesktopRoot } = options;
  if (session.disposed || !session.reconciler) {
    return;
  }
  session.reactRoot = renderDesktopFrameChild({
    existingRoot: session.reactRoot,
    runtime,
    child: runtime.createElement(DesktopRoot, {
      snapshot: session.reconciler.snapshot,
      retry: (part: Part) => {
        return retryDesktopPart({ session, part });
      },
      onRefreshPartStatus: (part: Part) => {
        return refreshDesktopPartStatus({ session, part });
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
}

async function _mountDesktopStart(params: {
  session: DesktopSession;
  initialSnapshot: HostSnapshot;
  options?: StartDesktopOptions;
}): Promise<void> {
  const { session, initialSnapshot, options } = params;
  const [runtime, { DesktopRoot }] = await Promise.all([
    loadDesktopFrameRuntime(),
    (options?.loadDesktopRoot ?? loadDefaultDesktopRoot)(),
  ]);
  if (session.disposed) {
    return;
  }
  clearDesktopHandshakeDiagnostic();
  syncDesktopPartDiagnosticsFromSnapshot(initialSnapshot);
  session.reconciler = makeReconcilerFromSnapshot(initialSnapshot);
  session.pendingEvents.splice(0).forEach((event) => {
    _processHostEvent({ session, event });
  });
  flushDeferredStartupIntents({
    intents: session.startupIntents,
    lastSeq: session.reconciler.lastSeq,
    onCoveredAbout: dispatchDesktopAboutEvent,
    onCoveredClose: (payload) => {
      if (!session.pendingClose && !session.deferredGapClose) {
        applyClosePayloadToSession({ session, payload });
      }
    },
    onAheadEvent: (event) => {
      _processHostEvent({ session, event });
    },
  });
  session.renderStart = () => {
    _renderDesktopRoot({ session, runtime, DesktopRoot });
  };
  session.renderStart();
}

async function _mountHandshakeRecovery(params: {
  session: DesktopSession;
  failure: DesktopHandshakeFailure;
  options?: StartDesktopOptions;
}): Promise<void> {
  const { session, failure, options } = params;
  recordDesktopHandshakeDiagnostic(failure);
  const [runtime, { DesktopHandshakeRecovery }] = await Promise.all([
    loadDesktopFrameRuntime(),
    (options?.loadHandshakeRecovery ?? loadDefaultHandshakeRecovery)(),
  ]);
  if (session.disposed) {
    return;
  }
  session.reactRoot = renderDesktopFrameChild({
    existingRoot: session.reactRoot,
    runtime,
    child: runtime.createElement(DesktopHandshakeRecovery, {
      failureReason: failure.reason,
      canRetry: failure.retryable,
      onRetry: failure.retryable
        ? () => {
            return _runHandshakeAttempt({ session, options });
          }
        : undefined,
    }),
  });
}

async function _ensureHostEventSubscription(
  session: DesktopSession,
): Promise<boolean> {
  if (session.unlisten) {
    return true;
  }
  const unlisten = await subscribeToValidatedHostEvents((event) => {
    _processHostEvent({ session, event });
  });
  if (session.disposed) {
    safeCallUnlisten(unlisten);
    return false;
  }
  session.unlisten = unlisten;
  return true;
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
  _resetAttemptState(session);
  try {
    if (!(await _ensureHostEventSubscription(session))) {
      return;
    }
    const initialSnapshot = await fetchValidatedHostSnapshot();
    if (session.disposed) {
      return;
    }
    await _mountDesktopStart({ session, initialSnapshot, options });
  } catch (error) {
    if (session.disposed) {
      return;
    }
    const failure = getHandshakeFailureFromError(error);
    if (failure.retryable) {
      _resetAttemptState(session);
    } else {
      _resetTransportState(session);
    }
    await _mountHandshakeRecovery({ session, failure, options });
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
    startupIntents: makeDeferredStartupIntents(),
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
 * Boots the desktop window before importing app UI, marking the platform,
 * subscribing before `host_snapshot`, and keeping failures in recovery.
 */
export async function startDesktop(
  options?: StartDesktopOptions,
): Promise<void> {
  markDesktopPlatform();
  stopDesktop();
  const session = _makeDesktopSession();
  await _runHandshakeAttempt({ session, options });
}
