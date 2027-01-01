import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { ServerApiJobSessionProbeHelpers } from "$/ServerApiClient/ServerApiJobSessionProbeHelpers.ts";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { JobTransportDeps } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";
import type { Session } from "@supabase/supabase-js";

/** Result of acquiring or verifying a scoped web bearer token. */
export type WebBearerDecision =
  | { kind: "ok"; accessToken: string }
  | { kind: "failure"; reply: JobReply };

type FencedSessionRead =
  | { kind: "ok"; session: unknown }
  | { kind: "failure"; reply: JobReply };

function _checkWebFence(
  options: Readonly<{
    ticket: Readonly<JobTicket>;
    signal?: AbortSignal;
    deps: Readonly<JobTransportDeps>;
    suspendOnUnavailable: boolean;
  }>,
): JobReply | undefined {
  const { ticket, signal, deps, suspendOnUnavailable } = options;
  if (
    ticket.scope.platform !== "web" ||
    !JobSession.isCurrent(ticket.scope, ticket.revision) ||
    deps.isDesktopHost()
  ) {
    return BackgroundJobFailureReplies.stale();
  }
  if (signal?.aborted) {
    return BackgroundJobFailureReplies.network();
  }
  if (JobSession.getSnapshot().state !== "ready" || !deps.isOnline()) {
    if (suspendOnUnavailable) {
      JobSession.suspend(ticket);
    }
    return BackgroundJobFailureReplies.session(0);
  }
  return undefined;
}

function _suspendSessionFailure(options: {
  ticket: Readonly<JobTicket>;
  status: 0 | 401;
}): { kind: "failure"; reply: JobReply } {
  JobSession.suspend(options.ticket);
  return {
    kind: "failure",
    reply: BackgroundJobFailureReplies.session(options.status),
  };
}

function _validateScopedSession(options: {
  session: unknown;
  ticket: Readonly<JobTicket>;
  invalidStatus: 0 | 401;
}): WebBearerDecision {
  const { session, ticket, invalidStatus } = options;
  const usable = ServerApiJobSessionProbeHelpers.isSessionUsableForUser({
    session,
    expectedUserId: ticket.scope.userId,
  });
  if (usable !== undefined) {
    return { kind: "ok", accessToken: usable.access_token.trim() };
  }
  if (typeof session === "object" && session !== null) {
    const rawUser = (session as { user?: { id?: unknown } }).user;
    if (
      typeof rawUser?.id === "string" &&
      rawUser.id.trim().length > 0 &&
      rawUser.id !== ticket.scope.userId
    ) {
      JobSession.suspend(ticket);
      return { kind: "failure", reply: BackgroundJobFailureReplies.stale() };
    }
  }
  return _suspendSessionFailure({ ticket, status: invalidStatus });
}

async function _readFencedWebSession(options: {
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
  sessionStatus: 0 | 401;
}): Promise<FencedSessionRead> {
  const { ticket, signal, deps, sessionStatus } = options;
  let rawReply: unknown;
  try {
    rawReply = await deps.getWebSession();
  } catch {
    const fenced = _checkWebFence({
      ticket,
      signal,
      deps,
      suspendOnUnavailable: true,
    });
    return fenced !== undefined
      ? { kind: "failure", reply: fenced }
      : _suspendSessionFailure({ ticket, status: sessionStatus });
  }
  const fenced = _checkWebFence({
    ticket,
    signal,
    deps,
    suspendOnUnavailable: true,
  });
  if (fenced !== undefined) {
    return { kind: "failure", reply: fenced };
  }
  const unpacked = ServerApiJobSessionProbeHelpers.unpackAuthReply(rawReply);
  if (!unpacked.valid || unpacked.error) {
    return _suspendSessionFailure({ ticket, status: sessionStatus });
  }
  return { kind: "ok", session: unpacked.session };
}

async function _readInitialWebBearer(
  options: Readonly<{
    ticket: Readonly<JobTicket>;
    signal?: AbortSignal;
    deps: Readonly<JobTransportDeps>;
  }>,
): Promise<WebBearerDecision> {
  const read = await _readFencedWebSession({ ...options, sessionStatus: 0 });
  if (read.kind === "failure") {
    return read;
  }
  return _validateScopedSession({
    session: read.session,
    ticket: options.ticket,
    invalidStatus: 0,
  });
}

type RetryBearerOptions = {
  ticket: Readonly<JobTicket>;
  rejectedBearer: string;
  refreshedBearer: string;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
};

async function _verifyLiveRetryBearer(
  options: Readonly<RetryBearerOptions>,
): Promise<WebBearerDecision> {
  const { ticket, rejectedBearer, refreshedBearer, signal, deps } = options;
  const read = await _readFencedWebSession({
    ticket,
    signal,
    deps,
    sessionStatus: 401,
  });
  if (read.kind === "failure") {
    return read;
  }
  const validated = _validateScopedSession({
    session: read.session,
    ticket,
    invalidStatus: 401,
  });
  if (validated.kind === "failure") {
    return validated;
  }
  const accessToken =
    validated.accessToken !== rejectedBearer
      ? validated.accessToken
      : refreshedBearer;
  if (accessToken === rejectedBearer) {
    return _suspendSessionFailure({ ticket, status: 401 });
  }
  return { kind: "ok", accessToken };
}

async function _invokeRefreshForJobs(options: {
  ticket: Readonly<JobTicket>;
  rejectedBearer: string;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
}): Promise<Session | undefined> {
  const { ticket, rejectedBearer, signal, deps } = options;
  try {
    return await deps.refreshForJobs(ticket, {
      rejectedAccessToken: rejectedBearer,
      isCurrent: () => {
        return (
          !signal?.aborted &&
          JobSession.isCurrent(ticket.scope, ticket.revision)
        );
      },
    });
  } catch {
    return undefined;
  }
}

async function _acquireRefreshedRetryBearer(
  options: Readonly<{
    ticket: Readonly<JobTicket>;
    rejectedBearer: string;
    signal?: AbortSignal;
    deps: Readonly<JobTransportDeps>;
  }>,
): Promise<WebBearerDecision> {
  const { ticket, rejectedBearer, signal, deps } = options;
  const fenceOptions = { ticket, signal, deps, suspendOnUnavailable: true };
  const preFence = _checkWebFence(fenceOptions);
  if (preFence !== undefined) {
    return { kind: "failure", reply: preFence };
  }
  const refreshed = await _invokeRefreshForJobs({
    ticket,
    rejectedBearer,
    signal,
    deps,
  });
  const postFence = _checkWebFence(fenceOptions);
  if (postFence !== undefined) {
    return { kind: "failure", reply: postFence };
  }
  const validated = _validateScopedSession({
    session: refreshed,
    ticket,
    invalidStatus: 401,
  });
  if (validated.kind === "failure") {
    return validated;
  }
  return await _verifyLiveRetryBearer({
    ticket,
    rejectedBearer,
    refreshedBearer: validated.accessToken,
    signal,
    deps,
  });
}

/**
 * Web session fencing, initial bearer validation, and 401 refresh verification
 * helpers used exclusively by `JobTransportWebHelpers`.
 */
export const JobTransportWebAuthHelpers = {
  /** Checks ticket, desktop-host, abort, ready, and online state on web. */
  checkWebFence: _checkWebFence,
  /** Lazily reads and validates the initial web bearer for `ticket`. */
  readInitialWebBearer: _readInitialWebBearer,
  /** Runs guarded refresh and live-session recheck after an initial 401. */
  acquireRefreshedRetryBearer: _acquireRefreshedRetryBearer,
};
