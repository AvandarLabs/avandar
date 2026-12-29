import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { JobTransportDesktopHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportDesktopHelpers.ts";
import { JobTransportHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";
import { JobTransportWebHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportWebHelpers.ts";
import { JobWakeError } from "$/ServerApiClient/JobWakeError.ts";
import { SessionExpiredError } from "$/ServerApiClient/ServerApiSessionRefresher.ts";
import type {
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { Platform } from "$/platform/types/Platform.types.ts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { JobTransportDeps } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";

export type { JobTransportDeps } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";

/** Categorized reason why a background job request was not admitted. */
export type JobUnavailableReason = "stale" | "unavailable";

/**
 * Thrown when a background job wake call cannot be admitted or published
 * because the captured session ticket is stale, unavailable, offline, or
 * missing the desktop bridge. Carries no HTTP `status` so callers never
 * confuse rejected admission with a fabricated HTTP 503.
 */
export class JobUnavailableError extends Error {
  /** Distinguishes superseded tickets (`stale`) from unavailable sessions. */
  readonly reason: JobUnavailableReason;

  constructor(reason: JobUnavailableReason) {
    super(
      reason === "stale"
        ? "Session is no longer current."
        : "Session is unavailable.",
    );
    this.name = "JobUnavailableError";
    this.reason = reason;
  }
}

let deps: JobTransportDeps = JobTransportHelpers.createDefaultDeps();

function _checkPrePlatformFence(options: {
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
  suspendOnOffline: boolean;
}): JobReply | undefined {
  const { ticket, signal, suspendOnOffline } = options;
  if (
    !JobSession.isCurrent(ticket.scope, ticket.revision) ||
    (ticket.scope.platform === "web" && deps.isDesktopHost())
  ) {
    return JobTransportHelpers.staleFailure();
  }
  if (JobSession.getSnapshot().state !== "ready") {
    return JobTransportHelpers.sessionFailure(0);
  }
  if (signal?.aborted) {
    return JobTransportHelpers.networkFailure();
  }
  if (!deps.isOnline()) {
    if (suspendOnOffline) {
      JobSession.suspend(ticket);
    }
    return JobTransportHelpers.sessionFailure(0);
  }
  return undefined;
}

function _classifyPlatformWaitError(options: {
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
}): JobReply {
  const { ticket, signal } = options;
  if (
    !JobSession.isCurrent(ticket.scope, ticket.revision) ||
    (ticket.scope.platform === "web" && deps.isDesktopHost())
  ) {
    return JobTransportHelpers.staleFailure();
  }
  if (signal?.aborted) {
    return JobTransportHelpers.networkFailure();
  }
  JobSession.suspend(ticket);
  return JobTransportHelpers.sessionFailure(0);
}

async function _executeValidated(options: {
  op: JobOp;
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
}): Promise<JobReply> {
  const { op, ticket, signal } = options;
  const preFence = _checkPrePlatformFence({
    ticket,
    signal,
    suspendOnOffline: false,
  });
  if (preFence !== undefined) {
    return preFence;
  }
  let platform: Platform;
  try {
    platform = await deps.waitForPlatform(signal);
  } catch {
    return _classifyPlatformWaitError({ ticket, signal });
  }
  if (platform !== ticket.scope.platform) {
    return JobTransportHelpers.staleFailure();
  }
  const postFence = _checkPrePlatformFence({
    ticket,
    signal,
    suspendOnOffline: true,
  });
  if (postFence !== undefined) {
    return postFence;
  }
  return platform === "desktop"
    ? await JobTransportDesktopHelpers.executeDesktop({
        op,
        ticket,
        signal,
        deps,
      })
    : await JobTransportWebHelpers.executeWeb({ op, ticket, signal, deps });
}

async function _execute(
  op: JobOp,
  ticket: Readonly<JobTicket>,
  signal?: AbortSignal,
): Promise<JobReply> {
  const parsedOp = BackgroundJobWire.parseJobOp(op);
  if (parsedOp === undefined) {
    return JobTransportHelpers.invalidFailure(0);
  }
  try {
    return await _executeValidated({ op: parsedOp, ticket, signal });
  } catch {
    if (!JobSession.isCurrent(ticket.scope, ticket.revision)) {
      return JobTransportHelpers.staleFailure();
    }
    return signal?.aborted
      ? JobTransportHelpers.networkFailure()
      : JobTransportHelpers.invalidFailure(0);
  }
}

function _mapWakeReply(reply: Readonly<JobReply>): null {
  if (reply.kind === "accepted" && reply.status === 204) {
    return null;
  }
  if (reply.kind === "failure") {
    if (reply.reason === "stale") {
      throw new JobUnavailableError("stale");
    }
    if (reply.reason === "session") {
      if (reply.status === 401) {
        throw new SessionExpiredError("jobs/wake");
      }
      throw new JobUnavailableError("unavailable");
    }
    if (reply.reason === "http" && reply.status === 401) {
      throw new SessionExpiredError("jobs/wake");
    }
    if (reply.reason === "network") {
      throw new JobWakeError(0);
    }
    throw new JobWakeError(reply.status);
  }
  throw new JobWakeError(0);
}

async function _wake(
  ticket: Readonly<JobTicket>,
  signal?: AbortSignal,
): Promise<null> {
  const reply = await _execute({ kind: "wake" }, ticket, signal);
  return _mapWakeReply(reply);
}

function _invokeWake(
  options: Readonly<{
    method: string;
    signal?: AbortSignal;
    expectedPlatform?: Platform;
  }>,
): Promise<null> {
  if (options.method !== "POST") {
    return Promise.reject(new JobWakeError(0));
  }
  const snapshot = JobSession.getSnapshot();
  if (snapshot.state !== "ready" || snapshot.scope === undefined) {
    return Promise.reject(new JobUnavailableError("unavailable"));
  }
  if (
    options.expectedPlatform !== undefined &&
    snapshot.scope.platform !== options.expectedPlatform
  ) {
    return Promise.reject(new JobUnavailableError("stale"));
  }
  const ticket: JobTicket = Object.freeze({
    scope: snapshot.scope,
    revision: snapshot.revision,
  });
  return _wake(ticket, options.signal);
}

/**
 * Shared platform-fenced executor for authenticated background job operations
 * (`byId`, `unfinished`, `cancel`, `wake`). Routes desktop work exclusively
 * through Bun-main IPC and web work through `JobHttp` with single-flight 401
 * refresh, preserving sanitized wake errors and null 204 results.
 */
export const JobTransport = {
  /** Executes one fenced background job operation and returns a `JobReply`. */
  execute: _execute,

  /** Executes a fenced wake operation, returning `null` or a typed error. */
  wake: _wake,

  /**
   * Synchronously captures the active `JobSession` ticket at adapter call time
   * and forwards a POST wake request without deferring unauthenticated calls.
   */
  invokeWake: _invokeWake,

  /** Test-only seam for injecting deterministic platform, auth, and fetch. */
  __configureForTests: (
    overrides: Readonly<Partial<JobTransportDeps>> | undefined,
  ): void => {
    deps =
      overrides === undefined
        ? JobTransportHelpers.createDefaultDeps()
        : { ...JobTransportHelpers.createDefaultDeps(), ...overrides };
  },

  /** Test-only seam restoring default production transport dependencies. */
  __resetForTests: (): void => {
    deps = JobTransportHelpers.createDefaultDeps();
  },
};
