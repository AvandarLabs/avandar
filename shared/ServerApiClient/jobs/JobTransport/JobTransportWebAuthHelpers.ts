import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { JobTransportHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { JobTransportDeps } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";
import type { Session } from "@supabase/supabase-js";

/** Result of acquiring or verifying a scoped web bearer token. */
export type WebBearerDecision =
  | { kind: "ok"; accessToken: string }
  | { kind: "failure"; reply: JobReply };

type FencedSessionRead =
  | { kind: "ok"; session: Session | null }
  | { kind: "failure"; reply: JobReply };

function _checkWebFence(options: {
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
  suspendOnUnavailable: boolean;
}): JobReply | undefined {
  const { ticket, signal, deps, suspendOnUnavailable } = options;
  if (
    ticket.scope.platform !== "web" ||
    !JobSession.isCurrent(ticket.scope, ticket.revision) ||
    deps.isDesktopHost()
  ) {
    return JobTransportHelpers.staleFailure();
  }
  if (signal?.aborted) {
    return JobTransportHelpers.networkFailure();
  }
  if (JobSession.getSnapshot().state !== "ready" || !deps.isOnline()) {
    if (suspendOnUnavailable) {
      JobSession.suspend(ticket);
    }
    return JobTransportHelpers.sessionFailure(0);
  }
  return undefined;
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
    if (fenced !== undefined) {
      return { kind: "failure", reply: fenced };
    }
    JobSession.suspend(ticket);
    return {
      kind: "failure",
      reply: JobTransportHelpers.sessionFailure(sessionStatus),
    };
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
  const validReply =
    typeof rawReply === "object" &&
    rawReply !== null &&
    "data" in rawReply &&
    typeof (rawReply as { data?: unknown }).data === "object" &&
    (rawReply as { data?: unknown }).data !== null;
  const replyRecord = validReply
    ? (rawReply as { data: { session?: Session | null }; error?: unknown })
    : undefined;
  if (replyRecord === undefined || replyRecord.error) {
    JobSession.suspend(ticket);
    return {
      kind: "failure",
      reply: JobTransportHelpers.sessionFailure(sessionStatus),
    };
  }
  return { kind: "ok", session: replyRecord.data.session ?? null };
}

async function _readInitialWebBearer(options: {
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
}): Promise<WebBearerDecision> {
  const read = await _readFencedWebSession({ ...options, sessionStatus: 0 });
  if (read.kind === "failure") {
    return read;
  }
  const session = read.session;
  const userId =
    typeof session === "object" && session !== null
      ? session.user?.id
      : undefined;
  const accessToken =
    typeof session === "object" &&
    session !== null &&
    typeof session.access_token === "string"
      ? session.access_token.trim()
      : "";
  if (!session || typeof userId !== "string" || accessToken.length === 0) {
    JobSession.suspend(options.ticket);
    return { kind: "failure", reply: JobTransportHelpers.sessionFailure(0) };
  }
  if (userId !== options.ticket.scope.userId) {
    JobSession.suspend(options.ticket);
    return { kind: "failure", reply: JobTransportHelpers.staleFailure() };
  }
  return { kind: "ok", accessToken };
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
  const liveSession = read.session;
  if (
    typeof liveSession !== "object" ||
    liveSession === null ||
    typeof liveSession.user?.id !== "string" ||
    typeof liveSession.access_token !== "string"
  ) {
    JobSession.suspend(ticket);
    return { kind: "failure", reply: JobTransportHelpers.sessionFailure(401) };
  }
  if (liveSession.user.id !== ticket.scope.userId) {
    JobSession.suspend(ticket);
    return { kind: "failure", reply: JobTransportHelpers.staleFailure() };
  }
  const liveToken = liveSession.access_token.trim();
  if (liveToken.length === 0) {
    JobSession.suspend(ticket);
    return { kind: "failure", reply: JobTransportHelpers.sessionFailure(401) };
  }
  return {
    kind: "ok",
    accessToken: liveToken !== rejectedBearer ? liveToken : refreshedBearer,
  };
}

async function _acquireRefreshedRetryBearer(options: {
  ticket: Readonly<JobTicket>;
  rejectedBearer: string;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
}): Promise<WebBearerDecision> {
  const { ticket, rejectedBearer, signal, deps } = options;
  const preFence = _checkWebFence({
    ticket,
    signal,
    deps,
    suspendOnUnavailable: true,
  });
  if (preFence !== undefined) {
    return { kind: "failure", reply: preFence };
  }
  let refreshed: Session | undefined;
  try {
    refreshed = await deps.refreshForJobs(ticket, {
      rejectedAccessToken: rejectedBearer,
    });
  } catch {
    refreshed = undefined;
  }
  const postFence = _checkWebFence({
    ticket,
    signal,
    deps,
    suspendOnUnavailable: true,
  });
  if (postFence !== undefined) {
    return { kind: "failure", reply: postFence };
  }
  const refreshedToken =
    typeof refreshed === "object" &&
    refreshed !== null &&
    typeof refreshed.access_token === "string"
      ? refreshed.access_token.trim()
      : "";
  const refreshedUserId =
    typeof refreshed === "object" && refreshed !== null
      ? refreshed.user?.id
      : undefined;
  if (typeof refreshedUserId !== "string" || refreshedToken.length === 0) {
    JobSession.suspend(ticket);
    return { kind: "failure", reply: JobTransportHelpers.sessionFailure(401) };
  }
  if (refreshedUserId !== ticket.scope.userId) {
    JobSession.suspend(ticket);
    return { kind: "failure", reply: JobTransportHelpers.staleFailure() };
  }
  return await _verifyLiveRetryBearer({
    ticket,
    rejectedBearer,
    refreshedBearer: refreshedToken,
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
