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

function _checkPostAwaitWebFence(options: {
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
  sessionStatus: 0 | 401;
}): JobReply | undefined {
  const { ticket, signal, deps, sessionStatus } = options;
  if (!JobSession.isCurrent(ticket.scope, ticket.revision)) {
    return JobTransportHelpers.staleFailure();
  }
  if (deps.isDesktopHost()) {
    return JobTransportHelpers.staleFailure();
  }
  if (signal?.aborted) {
    return JobTransportHelpers.networkFailure();
  }
  if (JobSession.getSnapshot().state !== "ready" || !deps.isOnline()) {
    return JobTransportHelpers.sessionFailure(sessionStatus);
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
  let sessionReply: Awaited<ReturnType<JobTransportDeps["getWebSession"]>>;
  try {
    sessionReply = await deps.getWebSession();
  } catch {
    const fenced = _checkPostAwaitWebFence(options);
    if (fenced !== undefined) {
      return { kind: "failure", reply: fenced };
    }
    JobSession.suspend(ticket);
    return {
      kind: "failure",
      reply: JobTransportHelpers.sessionFailure(sessionStatus),
    };
  }
  const fenced = _checkPostAwaitWebFence({
    ticket,
    signal,
    deps,
    sessionStatus,
  });
  if (fenced !== undefined) {
    return { kind: "failure", reply: fenced };
  }
  if (sessionReply.error) {
    JobSession.suspend(ticket);
    return {
      kind: "failure",
      reply: JobTransportHelpers.sessionFailure(sessionStatus),
    };
  }
  return { kind: "ok", session: sessionReply.data.session };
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
  const userId = session?.user?.id;
  const accessToken =
    typeof session?.access_token === "string"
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
  if (!liveSession || liveSession.user?.id !== ticket.scope.userId) {
    JobSession.suspend(ticket);
    return { kind: "failure", reply: JobTransportHelpers.staleFailure() };
  }
  const liveToken =
    typeof liveSession.access_token === "string"
      ? liveSession.access_token.trim()
      : "";
  const chosenBearer =
    liveToken.length > 0 && liveToken !== rejectedBearer
      ? liveToken
      : refreshedBearer;
  return { kind: "ok", accessToken: chosenBearer };
}

async function _acquireRefreshedRetryBearer(options: {
  ticket: Readonly<JobTicket>;
  rejectedBearer: string;
  signal?: AbortSignal;
  deps: Readonly<JobTransportDeps>;
}): Promise<WebBearerDecision> {
  const { ticket, rejectedBearer, signal, deps } = options;
  const preFence = _checkPostAwaitWebFence({
    ticket,
    signal,
    deps,
    sessionStatus: 401,
  });
  if (preFence !== undefined) {
    if (preFence.kind === "failure" && preFence.reason === "session") {
      JobSession.suspend(ticket);
    }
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
  const postFence = _checkPostAwaitWebFence({
    ticket,
    signal,
    deps,
    sessionStatus: 401,
  });
  if (postFence !== undefined) {
    return { kind: "failure", reply: postFence };
  }
  if (refreshed === undefined) {
    JobSession.suspend(ticket);
    return { kind: "failure", reply: JobTransportHelpers.sessionFailure(401) };
  }
  const refreshedToken = refreshed.access_token.trim();
  if (
    refreshed.user?.id !== ticket.scope.userId ||
    refreshedToken.length === 0
  ) {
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
  /** Checks post-await ticket, desktop-host, abort, ready, and online state. */
  checkPostAwaitWebFence: _checkPostAwaitWebFence,
  /** Lazily reads and validates the initial web bearer for `ticket`. */
  readInitialWebBearer: _readInitialWebBearer,
  /** Runs guarded refresh and live-session recheck after an initial 401. */
  acquireRefreshedRetryBearer: _acquireRefreshedRetryBearer,
};
