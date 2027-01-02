import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { JobHttp } from "$/ServerApiClient/jobs/JobHttp/JobHttp.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { JobTransportHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";
import { JobTransportWebAuthHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportWebAuthHelpers.ts";
import type {
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { JobTransportDeps } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";

type WebEndpointConfig = {
  supabaseUrl: string;
  supabaseAnonKey: string;
};

type SendWebAttemptOptions = {
  op: JobOp;
  ticket: Readonly<JobTicket>;
  config: Readonly<WebEndpointConfig>;
  accessToken: string;
  signal?: AbortSignal;
  canSend?: () => boolean;
  deps: Readonly<JobTransportDeps>;
};

type RecoverWeb401Options = {
  op: JobOp;
  ticket: Readonly<JobTicket>;
  config: Readonly<WebEndpointConfig>;
  rejectedBearer: string;
  signal?: AbortSignal;
  canSend?: () => boolean;
  deps: Readonly<JobTransportDeps>;
};

function _isCurrentReadyWeb(options: {
  ticket: Readonly<JobTicket>;
  deps: Readonly<JobTransportDeps>;
}): boolean {
  const { ticket, deps } = options;
  return (
    ticket.scope.platform === "web" &&
    !deps.isDesktopHost() &&
    deps.isOnline() &&
    JobSession.isCurrent(ticket.scope, ticket.revision) &&
    JobSession.getSnapshot().state === "ready"
  );
}

function _readWebEndpointConfig(
  deps: Readonly<JobTransportDeps>,
): WebEndpointConfig | undefined {
  try {
    const supabaseUrl = deps.getSupabaseUrl().trim();
    const supabaseAnonKey = deps.getSupabaseAnonKey().trim();
    if (supabaseUrl.length === 0 || supabaseAnonKey.length === 0) {
      return undefined;
    }
    return { supabaseUrl, supabaseAnonKey };
  } catch {
    return undefined;
  }
}

async function _sendWebAttempt(
  options: Readonly<SendWebAttemptOptions>,
): Promise<JobReply> {
  const { op, ticket, config, accessToken, signal, canSend, deps } = options;
  const preFence = JobTransportWebAuthHelpers.checkWebFence({
    ticket,
    signal,
    deps,
    suspendOnUnavailable: true,
  });
  if (preFence !== undefined) {
    return preFence;
  }
  // Nothing is awaited between this check and the request.
  if (canSend?.() === false) {
    return BackgroundJobFailureReplies.network();
  }
  const rawReply = await JobHttp.send({
    op,
    userId: ticket.scope.userId,
    accessToken,
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: config.supabaseAnonKey,
    fetchImpl: deps.fetchImpl,
    signal,
    isCurrent: () => {
      return _isCurrentReadyWeb({ ticket, deps });
    },
  });
  const postFence = JobTransportWebAuthHelpers.checkWebFence({
    ticket,
    signal,
    deps,
    suspendOnUnavailable: true,
  });
  if (postFence !== undefined) {
    return postFence;
  }
  return JobTransportHelpers.validateReplyForOp({
    op,
    rawReply,
    expectedUserId: ticket.scope.userId,
  });
}

async function _recoverWebAfter401(
  options: Readonly<RecoverWeb401Options>,
): Promise<JobReply> {
  const { op, ticket, config, rejectedBearer, signal, canSend, deps } = options;
  const retryBearer =
    await JobTransportWebAuthHelpers.acquireRefreshedRetryBearer({
      ticket,
      rejectedBearer,
      signal,
      deps,
    });
  if (retryBearer.kind === "failure") {
    return retryBearer.reply;
  }
  if (!BackgroundJobWire.canResendAfterRejection(op.kind)) {
    return BackgroundJobFailureReplies.sessionRefreshed();
  }
  const retryReply = await _sendWebAttempt({
    op,
    ticket,
    config,
    accessToken: retryBearer.accessToken,
    signal,
    canSend,
    deps,
  });
  if (
    retryReply.kind === "failure" &&
    retryReply.reason === "http" &&
    retryReply.status === 401
  ) {
    JobSession.suspend(ticket);
    return BackgroundJobFailureReplies.session(401);
  }
  return retryReply;
}

async function _sendInitialAndRecover(
  options: Readonly<SendWebAttemptOptions>,
): Promise<JobReply> {
  const firstReply = await _sendWebAttempt(options);
  if (
    firstReply.kind === "failure" &&
    firstReply.reason === "http" &&
    firstReply.status === 401
  ) {
    return await _recoverWebAfter401({
      op: options.op,
      ticket: options.ticket,
      config: options.config,
      rejectedBearer: options.accessToken,
      signal: options.signal,
      canSend: options.canSend,
      deps: options.deps,
    });
  }
  return firstReply;
}

type ExecuteWebOptions = {
  op: JobOp;
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
  canSend?: () => boolean;
  deps: Readonly<JobTransportDeps>;
};

async function _executeWeb(
  options: Readonly<ExecuteWebOptions>,
): Promise<JobReply> {
  const { op, ticket, signal, canSend, deps } = options;
  const preFence = JobTransportWebAuthHelpers.checkWebFence({
    ticket,
    signal,
    deps,
    suspendOnUnavailable: false,
  });
  if (preFence !== undefined) {
    return preFence;
  }
  const config = _readWebEndpointConfig(deps);
  if (config === undefined) {
    return BackgroundJobFailureReplies.invalid(0);
  }
  const initial = await JobTransportWebAuthHelpers.readInitialWebBearer({
    ticket,
    signal,
    deps,
  });
  if (initial.kind === "failure") {
    return initial.reply;
  }
  return await _sendInitialAndRecover({
    op,
    ticket,
    config,
    accessToken: initial.accessToken,
    signal,
    canSend,
    deps,
  });
}

/**
 * Web-side background job HTTP execution and single-retry 401 recovery helpers
 * used exclusively by `JobTransport`. A paid start is never resent.
 */
export const JobTransportWebHelpers = {
  /**
   * Executes one owner-fenced web background job op, refreshing once on 401
   * and resending only operations that cannot spend money.
   */
  executeWeb: _executeWeb,
};
