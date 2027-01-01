/**
 * Desktop boot orchestration: marks the platform synchronously, subscribes
 * before `host_snapshot`, records diagnostics, and mounts desktop UI.
 */

import { noop } from "@avandar/utils";
import { match } from "ts-pattern";
import { DesktopAboutEvents } from "./DesktopAboutEvents";
import { DesktopDiagnostics } from "./DesktopDiagnostics";
import { DesktopErrorClassification } from "./DesktopErrorClassification";
import { DesktopHostRuntime } from "./DesktopHostRuntime";
import { DesktopPartRetry } from "./DesktopPartRetry";
import { DesktopResnapshot } from "./DesktopResnapshot";
import { DesktopStartupIntents } from "./DesktopStartupIntents";
import { HostEventReconciler } from "./HostEventReconciler";
import type {
  HostCloseReplyRequest,
  HostEvent,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { DesktopHandshakeFailure } from "./DesktopErrorClassification";
import type {
  DesktopFrameRuntime,
  StartDesktopOptions,
} from "./DesktopHostRuntime";
import type { DesktopPartRetrySession } from "./DesktopPartRetry";
import type { DeferredStartupIntents } from "./DesktopStartupIntents";
import type { Root } from "react-dom/client";

export type { StartDesktopOptions } from "./DesktopHostRuntime";

type DesktopSession = DesktopPartRetrySession & {
  isHandshaking: boolean;
  unlisten?: () => unknown;
  stopMenuSync?: () => void;
  reactRoot?: Root;
  pendingEvents: HostEvent[];
  startupIntents: DeferredStartupIntents;
};

type SessionHostEvent = { session: DesktopSession; event: HostEvent };

const MAX_BUFFERED_EVENTS = 64;

let _activeCleanup: (() => void) | undefined;

function _resetAttemptState(session: DesktopSession): void {
  session.stopMenuSync?.();
  session.stopMenuSync = undefined;
  session.pendingEvents.length = 0;
  session.retryingParts.clear();
  DesktopResnapshot.resetState(session);
}

function _resetTransportState(session: DesktopSession): void {
  DesktopHostRuntime.safeCallUnlisten(session.unlisten);
  session.unlisten = undefined;
  _resetAttemptState(session);
  DesktopStartupIntents.clear(session.startupIntents);
}

function _applyReconciledEvent(options: {
  session: DesktopSession;
  event: HostEvent;
  previousSnapshot: HostSnapshot;
  nextSnapshot: HostSnapshot;
}): void {
  const { session, event, previousSnapshot, nextSnapshot } = options;
  match(event)
    .with({ kind: "close" }, (closeEvent) => {
      DesktopResnapshot.applyClosePayloadToSession({
        session,
        payload: closeEvent.payload,
      });
    })
    .with({ kind: "menu" }, (menuEvent) => {
      if (menuEvent.payload.action === "about") {
        DesktopAboutEvents.dispatch();
      }
    })
    .with({ kind: "parts" }, () => {
      const confirmableParts =
        DesktopPartRetry.collectPartsEventConfirmableParts({
          session,
          previousSnapshot,
          nextSnapshot,
        });
      const reconciled = HostEventReconciler.reconcileRetryAttempts({
        attemptedRetryParts: session.attemptedRetryParts,
        partRetryStates: HostEventReconciler.reconcilePartRetryStates({
          partRetryStates: session.partRetryStates,
          previousSnapshot,
          nextSnapshot,
        }),
        nextSnapshot,
        confirmableParts,
      });
      session.partRetryStates = reconciled.partRetryStates;
      session.attemptedRetryParts = reconciled.attemptedRetryParts;
      DesktopDiagnostics.syncPartsFromSnapshot(nextSnapshot);
    })
    .exhaustive();
  session.renderStart?.();
}

function _bufferPreMountEvent({ session, event }: SessionHostEvent): void {
  DesktopStartupIntents.recordPreMount({
    intents: session.startupIntents,
    event,
  });
  if (session.pendingEvents.length >= MAX_BUFFERED_EVENTS) {
    session.pendingEvents.shift();
  }
  session.pendingEvents.push(event);
}

function _processHostEvent({ session, event }: SessionHostEvent): void {
  if (session.disposed) {
    return;
  }
  if (!session.reconciler) {
    _bufferPreMountEvent({ session, event });
    return;
  }
  const previousSnapshot = session.reconciler.snapshot;
  const reconciled = HostEventReconciler.reconcileEvent({
    state: session.reconciler,
    event,
  });
  session.reconciler = reconciled.state;
  match(reconciled.action)
    .with("ignore", noop)
    .with("apply", () => {
      DesktopStartupIntents.clearReconciled({
        intents: session.startupIntents,
        event,
      });
      _applyReconciledEvent({
        session,
        event,
        previousSnapshot,
        nextSnapshot: reconciled.state.snapshot,
      });
    })
    .with("resnapshot", () => {
      DesktopStartupIntents.clearReconciled({
        intents: session.startupIntents,
        event,
      });
      DesktopResnapshot.deferGapEventAndResnapshot({ session, event });
    })
    .exhaustive();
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
    await DesktopHostRuntime.invokeHostCloseReply(reply);
    if (!session.disposed) {
      clearIfMatching();
    }
  } catch (error) {
    if (session.disposed) {
      return;
    }
    const failure =
      DesktopErrorClassification.getCloseReplyFailureFromError(error);
    DesktopDiagnostics.recordClose(failure);
    if (failure.code === "close_reply_unknown") {
      clearIfMatching();
    } else if (session.pendingClose?.id === reply.id) {
      session.hasCloseReplyError = true;
      session.renderStart?.();
    }
  }
}

function _renderDesktopStart(options: {
  session: DesktopSession;
  runtime: DesktopFrameRuntime;
  DesktopStart: (typeof import("./DesktopStart"))["DesktopStart"];
}): void {
  const { session, runtime, DesktopStart } = options;
  if (session.disposed || !session.reconciler) {
    return;
  }
  session.reactRoot = DesktopHostRuntime.renderDesktopFrameChild({
    existingRoot: session.reactRoot,
    runtime,
    child: runtime.createElement(DesktopStart, {
      snapshot: session.reconciler.snapshot,
      retry: (part: Part) => {
        return DesktopPartRetry.retryPart({ session, part });
      },
      onRefreshPartStatus: (part: Part) => {
        return DesktopPartRetry.refreshPartStatus({ session, part });
      },
      partRetryStates: session.partRetryStates,
      pendingClose: session.pendingClose,
      hasCloseReplyError: session.hasCloseReplyError,
      onReplyClose: (reply: HostCloseReplyRequest) => {
        return _replyClose({ session, reply });
      },
    }),
  });
}

async function _mountDesktopStart(params: {
  session: DesktopSession;
  initialSnapshot: HostSnapshot;
  options?: StartDesktopOptions;
}): Promise<void> {
  const { session, initialSnapshot, options } = params;
  const [runtime, { DesktopStart }, { DesktopMenuSync }] = await Promise.all([
    DesktopHostRuntime.loadDesktopFrameRuntime(),
    (options?.loadDesktopStart ?? DesktopHostRuntime.loadDefaultDesktopStart)(),
    DesktopHostRuntime.loadDefaultMenuSync(),
  ]);
  if (session.disposed) {
    return;
  }
  DesktopDiagnostics.clearHandshake();
  DesktopDiagnostics.syncPartsFromSnapshot(initialSnapshot);
  session.reconciler = HostEventReconciler.makeFromSnapshot(initialSnapshot);
  session.pendingEvents.splice(0).forEach((event) => {
    _processHostEvent({ session, event });
  });
  DesktopStartupIntents.flush({
    intents: session.startupIntents,
    lastSeq: session.reconciler.lastSeq,
    onCoveredAbout: DesktopAboutEvents.dispatch,
    onCoveredClose: (payload) => {
      if (!session.pendingClose && !session.deferredGapClose) {
        DesktopResnapshot.applyClosePayloadToSession({ session, payload });
      }
    },
    onAheadEvent: (event) => {
      _processHostEvent({ session, event });
    },
  });
  session.stopMenuSync = DesktopMenuSync.start({
    syncMenu: DesktopHostRuntime.invokeHostSetMenu,
  });
  session.renderStart = () => {
    _renderDesktopStart({ session, runtime, DesktopStart });
  };
  session.renderStart();
}

async function _mountHandshakeRecovery(params: {
  session: DesktopSession;
  failure: DesktopHandshakeFailure;
  options?: StartDesktopOptions;
}): Promise<void> {
  const { session, failure, options } = params;
  DesktopDiagnostics.recordHandshake(failure);
  const [runtime, { DesktopHandshakeRecovery }] = await Promise.all([
    DesktopHostRuntime.loadDesktopFrameRuntime(),
    (
      options?.loadHandshakeRecovery ??
      DesktopHostRuntime.loadDefaultHandshakeRecovery
    )(),
  ]);
  if (session.disposed) {
    return;
  }
  session.reactRoot = DesktopHostRuntime.renderDesktopFrameChild({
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
  const unlisten = await DesktopHostRuntime.subscribeToValidatedHostEvents(
    (event) => {
      _processHostEvent({ session, event });
    },
  );
  if (session.disposed) {
    DesktopHostRuntime.safeCallUnlisten(unlisten);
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
    const initialSnapshot =
      await DesktopHostRuntime.fetchValidatedHostSnapshot();
    if (session.disposed) {
      return;
    }
    await _mountDesktopStart({ session, initialSnapshot, options });
  } catch (error) {
    if (session.disposed) {
      return;
    }
    const failure =
      DesktopErrorClassification.getHandshakeFailureFromError(error);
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
    ...DesktopResnapshot.makeInitialSession(DesktopAboutEvents.dispatch),
    isHandshaking: false,
    pendingEvents: [],
    retryingParts: new Set(),
    startupIntents: DesktopStartupIntents.make(),
  };
  _activeCleanup = () => {
    session.disposed = true;
    _resetTransportState(session);
    DesktopAboutEvents.reset();
    DesktopDiagnostics.reset();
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
  DesktopHostRuntime.markDesktopPlatform();
  stopDesktop();
  const session = _makeDesktopSession();
  await _runHandshakeAttempt({ session, options });
}
