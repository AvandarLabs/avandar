import { BackgroundJobContracts } from "../../../../../shared/platform/ipc/contracts/BackgroundJobContracts";
import { BackgroundJobFailureReplies } from "../../../../../shared/platform/ipc/contracts/BackgroundJobFailureReplies";
import { BackgroundJobWire } from "../../../../../shared/platform/ipc/contracts/BackgroundJobWire";
import { JobHttp } from "../../../../../shared/ServerApiClient/jobs/JobHttp/JobHttp";
import { BackgroundJobAuthHelpers } from "./BackgroundJobAuthHelpers";
import type {
  DesktopSession,
  JobOp,
  JobReply,
  Owner,
} from "../../../../../shared/platform/ipc/contracts/BackgroundJobContracts";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import type { JobAuth } from "../registerAuthHandlers/registerAuthHandlers";
import type { BackgroundJobAuthContext } from "./BackgroundJobAuthHelpers";

// The renderer stops waiting 45 seconds after it asks, and one HTTP request
// may take 15. Sending within 25 leaves 5 seconds to spare, so the renderer
// still hears the answer to anything sent.
const NON_RESENDABLE_SEND_DEADLINE_MS = 25_000;

/**
 * Registration options for {@link BackgroundJobHandlers.register}, combining
 * the target `IpcServer` with shared auth and transport state.
 */
export type RegisterBackgroundJobHandlersOptions = BackgroundJobAuthContext & {
  server: IpcServer;
};

function _sendWithOwnerFence(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    op: JobOp;
    accessToken: string;
  }>,
): Promise<JobReply> {
  const { context, owner, op, accessToken } = options;
  return JobHttp.send({
    op,
    userId: owner.userId,
    accessToken,
    supabaseUrl: context.supabaseUrl,
    supabaseAnonKey: context.supabaseAnonKey,
    fetchImpl: context.fetchImpl,
    isCurrent: () => {
      return (
        BackgroundJobAuthHelpers.inspectOwnerSession({ context, owner })
          .kind === "online"
      );
    },
  });
}

async function _resendWithRefreshedToken(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    op: JobOp;
    accessToken: string;
  }>,
): Promise<JobReply> {
  const { context, owner, op, accessToken } = options;
  const retryReply = await _sendWithOwnerFence({
    context,
    owner,
    op,
    accessToken,
  });
  if (
    retryReply.kind === "failure" &&
    retryReply.reason === "http" &&
    retryReply.status === 401
  ) {
    context.jobAuth.suspend(owner, accessToken);
    return BackgroundJobAuthHelpers.sessionOrStaleReply({
      context,
      owner,
      status: 401,
    });
  }
  return BackgroundJobAuthHelpers.finalizeExecuteReply({
    context,
    owner,
    reply: retryReply,
  });
}

async function _retryUnauthorizedExecute(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    op: JobOp;
    rejectedToken: string;
  }>,
): Promise<JobReply> {
  const { context, owner, op, rejectedToken } = options;
  const retry = await BackgroundJobAuthHelpers.getRetryTokenAfter401({
    context,
    owner,
    rejectedToken,
  });
  if (retry.kind === "failure") {
    return retry.reply;
  }
  if (!BackgroundJobWire.canResendAfterRejection(op.kind)) {
    return BackgroundJobAuthHelpers.finalizeExecuteReply({
      context,
      owner,
      reply: BackgroundJobFailureReplies.sessionRefreshed(),
    });
  }
  return await _resendWithRefreshedToken({
    context,
    owner,
    op,
    accessToken: retry.accessToken,
  });
}

async function _runSessionRequest(
  options: Readonly<{ jobAuth: Readonly<JobAuth>; rawRequest: unknown }>,
): Promise<DesktopSession> {
  try {
    const request = BackgroundJobWire.parseSessionRequest(options.rawRequest);
    if (request === undefined) {
      return { kind: "unavailable" };
    }
    if (request.kind === "inspect") {
      return BackgroundJobWire.parseDesktopSession(options.jobAuth.snapshot());
    }
    const current = options.jobAuth.snapshot();
    if (
      current.kind === "session" &&
      current.owner.userId === request.owner.userId &&
      current.owner.generation === request.owner.generation
    ) {
      await options.jobAuth.refresh(request.owner);
    }
    return BackgroundJobWire.parseDesktopSession(options.jobAuth.snapshot());
  } catch {
    return { kind: "unavailable" };
  }
}

/**
 * Returns whether an operation that must never be resent waited so long for a
 * token that the renderer may give up before hearing the answer.
 */
function _isPastSendDeadline(
  options: Readonly<{ op: JobOp; receivedAtMs: number; nowMs: number }>,
): boolean {
  const { op, receivedAtMs, nowMs } = options;
  return (
    !BackgroundJobWire.canResendAfterRejection(op.kind) &&
    nowMs - receivedAtMs >= NON_RESENDABLE_SEND_DEADLINE_MS
  );
}

async function _executeValidatedRequest(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    op: JobOp;
  }>,
): Promise<JobReply> {
  const { context, owner, op } = options;
  const receivedAtMs = context.now();
  const initial = await BackgroundJobAuthHelpers.getInitialToken({
    context,
    owner,
  });
  if (initial.kind === "failure") {
    return initial.reply;
  }
  if (_isPastSendDeadline({ op, receivedAtMs, nowMs: context.now() })) {
    return BackgroundJobFailureReplies.network();
  }
  const firstReply = await _sendWithOwnerFence({
    context,
    owner,
    op,
    accessToken: initial.accessToken,
  });
  if (
    firstReply.kind === "failure" &&
    firstReply.reason === "http" &&
    firstReply.status === 401
  ) {
    return await _retryUnauthorizedExecute({
      context,
      owner,
      op,
      rejectedToken: initial.accessToken,
    });
  }
  return BackgroundJobAuthHelpers.finalizeExecuteReply({
    context,
    owner,
    reply: firstReply,
  });
}

async function _runExecuteRequest(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    rawRequest: unknown;
  }>,
): Promise<JobReply> {
  const { context, rawRequest } = options;
  try {
    const request = BackgroundJobWire.parseExecuteRequest(rawRequest);
    if (request === undefined) {
      return { kind: "failure", reason: "invalid", status: 0, data: null };
    }
    return await _executeValidatedRequest({
      context,
      owner: request.owner,
      op: request.op,
    });
  } catch {
    return { kind: "failure", reason: "invalid", status: 0, data: null };
  }
}

function _register(
  options: Readonly<RegisterBackgroundJobHandlersOptions>,
): void {
  const { server, ...context } = options;
  server.handle(BackgroundJobContracts.session, (rawRequest) => {
    return _runSessionRequest({ jobAuth: context.jobAuth, rawRequest });
  });
  server.handle(BackgroundJobContracts.execute, (rawRequest) => {
    return _runExecuteRequest({ context, rawRequest });
  });
}

/**
 * Main-process IPC handlers for desktop background job operations.
 * Registered by `registerServerApiHandlers`.
 */
export const BackgroundJobHandlers = {
  /** Registers `backgroundJobs.session` and `backgroundJobs.execute`. */
  register: _register,
};
