import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { JobTransportHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";
import type {
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type {
  DesktopJobScope,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { JobTransportDeps } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";

type DesktopTicket = Readonly<{ scope: DesktopJobScope; revision: number }>;

type DesktopIpcAttemptOutcome =
  | { kind: "reply"; rawReply: JobReply }
  | { kind: "failure"; reply: JobReply };

type DesktopFinalizeOptions = {
  op: JobOp;
  ticket: Readonly<JobTicket>;
  rawReply: JobReply;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
};

function _checkDesktopFence(options: {
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
  suspendOnUnavailable: boolean;
}): JobReply | undefined {
  const { ticket, signal, deps, suspendOnUnavailable } = options;
  if (
    ticket.scope.platform !== "desktop" ||
    !JobSession.isCurrent(ticket.scope, ticket.revision) ||
    !deps.isDesktopHost()
  ) {
    return BackgroundJobFailureReplies.stale();
  }
  if (signal?.aborted) {
    return BackgroundJobFailureReplies.network();
  }
  if (JobSession.getSnapshot().state !== "ready") {
    return BackgroundJobFailureReplies.session(0);
  }
  if (!deps.isOnline() || !deps.isDesktop() || !deps.isIpcBridgeAvailable()) {
    if (suspendOnUnavailable) {
      JobSession.suspend(ticket);
    }
    return BackgroundJobFailureReplies.session(0);
  }
  return undefined;
}

function _bindDesktopIpcController(options: {
  ticket: DesktopTicket;
  signal?: AbortSignal;
  timeoutMs: number;
}): {
  controller: AbortController;
  cleanup: () => void;
} {
  const { ticket, signal, timeoutMs } = options;
  const controller = new AbortController();
  const onParentAbort = () => {
    controller.abort();
  };
  if (signal?.aborted) {
    controller.abort();
  } else {
    signal?.addEventListener("abort", onParentAbort, { once: true });
  }
  const unsubscribe = JobSession.subscribe(
    () => {
      if (!JobSession.isCurrent(ticket.scope, ticket.revision)) {
        controller.abort();
      }
    },
    { passive: true },
  );
  const timerId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  return {
    controller,
    cleanup: () => {
      clearTimeout(timerId);
      signal?.removeEventListener("abort", onParentAbort);
      unsubscribe();
    },
  };
}

function _classifyDesktopIpcError(options: {
  ticket: DesktopTicket;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
}): JobReply {
  const { ticket, signal, deps } = options;
  if (
    !JobSession.isCurrent(ticket.scope, ticket.revision) ||
    !deps.isDesktopHost()
  ) {
    return BackgroundJobFailureReplies.stale();
  }
  if (signal?.aborted) {
    return BackgroundJobFailureReplies.network();
  }
  if (!deps.isOnline() || !deps.isDesktop() || !deps.isIpcBridgeAvailable()) {
    JobSession.suspend(ticket);
    return BackgroundJobFailureReplies.session(0);
  }
  return BackgroundJobFailureReplies.network();
}

async function _sendDesktopIpcAttempt(
  options: Readonly<{
    op: JobOp;
    ticket: DesktopTicket;
    signal?: AbortSignal;
    deps: Readonly<JobTransportDeps>;
  }>,
): Promise<DesktopIpcAttemptOutcome> {
  const { op, ticket, signal, deps } = options;
  const bound = _bindDesktopIpcController({
    ticket,
    signal,
    timeoutMs: deps.desktopIpcTimeoutMs,
  });
  try {
    const rawReply = await deps.callIpcExecute(
      {
        owner: {
          userId: ticket.scope.userId,
          generation: ticket.scope.mainGeneration,
        },
        op,
      },
      bound.controller.signal,
    );
    return { kind: "reply", rawReply };
  } catch {
    return {
      kind: "failure",
      reply: _classifyDesktopIpcError({
        ticket,
        signal,
        deps,
      }),
    };
  } finally {
    bound.cleanup();
  }
}

function _finalizeDesktopReply(
  options: Readonly<DesktopFinalizeOptions>,
): JobReply {
  const { op, ticket, rawReply, signal, deps } = options;
  const postFence = _checkDesktopFence({
    ticket,
    signal,
    deps,
    suspendOnUnavailable: true,
  });
  if (postFence !== undefined) {
    return postFence;
  }
  const reply = JobTransportHelpers.validateReplyForOp({
    op,
    rawReply,
    expectedUserId: ticket.scope.userId,
  });
  if (
    reply.kind === "failure" &&
    (reply.reason === "session" ||
      reply.reason === "stale" ||
      (reply.reason === "http" && reply.status === 401))
  ) {
    JobSession.suspend(ticket);
  }
  return reply;
}

async function _executeDesktop(
  options: Readonly<{
    op: JobOp;
    ticket: Readonly<JobTicket>;
    signal?: AbortSignal;
    deps: Readonly<JobTransportDeps>;
  }>,
): Promise<JobReply> {
  const { op, ticket, signal, deps } = options;
  const preFence = _checkDesktopFence({
    ticket,
    signal,
    deps,
    suspendOnUnavailable: true,
  });
  if (preFence !== undefined || ticket.scope.platform !== "desktop") {
    return preFence ?? BackgroundJobFailureReplies.stale();
  }
  const attempt = await _sendDesktopIpcAttempt({
    op,
    ticket: { scope: ticket.scope, revision: ticket.revision },
    signal,
    deps,
  });
  if (attempt.kind === "failure") {
    return attempt.reply;
  }
  return _finalizeDesktopReply({
    op,
    ticket,
    rawReply: attempt.rawReply,
    signal,
    deps,
  });
}

/** Bounded desktop IPC execution helpers used exclusively by `JobTransport`. */
export const JobTransportDesktopHelpers = {
  /** Executes one owner-fenced desktop background job op over IPC. */
  executeDesktop: _executeDesktop,
};
