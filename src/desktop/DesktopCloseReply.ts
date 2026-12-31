import { DesktopDiagnostics } from "./DesktopDiagnostics";
import { DesktopErrorClassification } from "./DesktopErrorClassification";
import { DesktopHostRuntime } from "./DesktopHostRuntime";
import type { HostCloseReplyRequest } from "$/platform/ipc/contracts/HostContracts";
import type { DesktopResnapshotSession } from "./desktopSession.types";

async function _send(
  options: Readonly<{
    session: DesktopResnapshotSession;
    reply: HostCloseReplyRequest;
  }>,
): Promise<void> {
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

/**
 * Answers the host's question whether the window may close.
 *
 * Used by `startDesktop` for the choice that a person makes in the close
 * prompt.
 */
export const DesktopCloseReply = {
  /**
   * Sends the choice and clears its prompt. The prompt stays, with an error,
   * when the host did not take the answer.
   */
  send: _send,
} as const;
