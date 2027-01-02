import { match } from "ts-pattern";
import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { JobTransportDesktopHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportDesktopHelpers.ts";
import { JobTransportHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportHelpers.ts";
import { JobTransportWebHelpers } from "$/ServerApiClient/jobs/JobTransport/JobTransportWebHelpers.ts";
import { JobUnavailableError } from "$/ServerApiClient/JobUnavailableError.ts";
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

let deps: JobTransportDeps = JobTransportHelpers.createDefaultDeps();

type ExecuteOptions = Readonly<{
  op: JobOp;
  ticket: Readonly<JobTicket>;
  signal?: AbortSignal;
  canSend?: () => boolean;
}>;

function _checkPrePlatformFence(
  options: Omit<ExecuteOptions, "op">,
): JobReply | undefined {
  const { ticket, signal, canSend } = options;
  if (
    !JobSession.isCurrent(ticket.scope, ticket.revision) ||
    (ticket.scope.platform === "desktop") !== deps.isDesktopHost()
  ) {
    return BackgroundJobFailureReplies.stale();
  }
  if (JobSession.getSnapshot().state !== "ready") {
    return BackgroundJobFailureReplies.session(0);
  }
  if (signal?.aborted || canSend?.() === false) {
    return BackgroundJobFailureReplies.network();
  }
  if (!deps.isOnline()) {
    JobSession.suspend(ticket);
    return BackgroundJobFailureReplies.session(0);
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
    (ticket.scope.platform === "desktop") !== deps.isDesktopHost()
  ) {
    return BackgroundJobFailureReplies.stale();
  }
  if (signal?.aborted) {
    return BackgroundJobFailureReplies.network();
  }
  JobSession.suspend(ticket);
  return BackgroundJobFailureReplies.session(0);
}

async function _executeValidated(options: ExecuteOptions): Promise<JobReply> {
  const { op, ticket, signal, canSend } = options;
  const preFence = _checkPrePlatformFence({ ticket, signal, canSend });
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
    return BackgroundJobFailureReplies.stale();
  }
  const postFence = _checkPrePlatformFence({ ticket, signal, canSend });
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
    : await JobTransportWebHelpers.executeWeb({
        op,
        ticket,
        signal,
        canSend,
        deps,
      });
}

async function _execute(
  op: JobOp,
  ticket: Readonly<JobTicket>,
  signal?: AbortSignal,
  canSend?: () => boolean,
): Promise<JobReply> {
  const parsedOp = BackgroundJobWire.parseJobOp(op);
  if (parsedOp === undefined) {
    return BackgroundJobFailureReplies.invalid(0);
  }
  try {
    return await _executeValidated({ op: parsedOp, ticket, signal, canSend });
  } catch {
    if (!JobSession.isCurrent(ticket.scope, ticket.revision)) {
      return BackgroundJobFailureReplies.stale();
    }
    return signal?.aborted
      ? BackgroundJobFailureReplies.network()
      : BackgroundJobFailureReplies.invalid(0);
  }
}

function _throwWakeFailure(
  failure: Readonly<Extract<JobReply, { kind: "failure" }>>,
): never {
  const { reason, status } = failure;
  return match(reason)
    .with("stale", () => {
      throw new JobUnavailableError("stale");
    })
    .with("session", () => {
      throw status === 401
        ? new SessionExpiredError("jobs/wake")
        : new JobUnavailableError("unavailable");
    })
    .with("http", () => {
      throw status === 401
        ? new SessionExpiredError("jobs/wake")
        : new JobWakeError(status);
    })
    .with("network", () => {
      throw new JobWakeError(0);
    })
    .with("cancel_not_allowed", "session_refreshed", "invalid", () => {
      throw new JobWakeError(status);
    })
    .exhaustive();
}

function _mapWakeReply(reply: Readonly<JobReply>): null {
  if (reply.kind === "accepted" && reply.status === 204) {
    return null;
  }
  if (reply.kind === "failure") {
    return _throwWakeFailure(reply);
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
 * (`byId`, `unfinished`, `cancel`, `wake`, `startGeocodeDataset`). Routes
 * desktop work exclusively through Bun-main IPC and web work through `JobHttp`
 * with single-flight 401 refresh, preserving sanitized wake errors and null 204
 * results. A 401 on a paid start refreshes the session without resending.
 */
export const JobTransport = {
  /**
   * Executes one fenced background job operation and returns a `JobReply`.
   * `signal` also stops a request already sent. `canSend` is asked right before
   * each send, and never stops one already sent.
   */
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
