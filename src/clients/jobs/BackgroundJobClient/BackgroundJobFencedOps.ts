import { match, P } from "ts-pattern";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire";
import { JobTransport, SessionExpiredError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { GeocodeStartRefusedError } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type {
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";

// Allow two 15-second HTTP attempts and time for session checks and refresh.
const WEB_MUTATION_TIMEOUT_MS = 45_000;

/**
 * The session ticket an operation is bound to, and what stops it.
 * `BackgroundJobClient` threads it through every scoped operation.
 */
export type ScopedOp = Readonly<{
  ticket: Readonly<JobTicket>;

  /** Aborting it also gives up on a request already sent. */
  signal?: AbortSignal;

  /** Asked right before the request is sent. When false, nothing is sent. */
  canSend?: () => boolean;
}>;

type FencedOp = Exclude<JobOp, { kind: "wake" }>;

function _hasValidTarget(op: FencedOp): boolean {
  return match(op)
    .with({ kind: "unfinished" }, () => {
      return true;
    })
    .with({ kind: "startGeocodeDataset" }, ({ datasetId }) => {
      return BackgroundJobWire.isValidUuid(datasetId);
    })
    .with({ kind: P.union("byId", "cancel") }, ({ jobId }) => {
      return BackgroundJobWire.isValidUuid(jobId);
    })
    .exhaustive();
}

function _mapFailureReply(
  options: Readonly<{
    reply: Extract<JobReply, { kind: "failure" }>;
    opKind: FencedOp["kind"];
  }>,
): never {
  const { reply, opKind } = options;
  if (reply.reason === "stale") {
    throw new BackgroundJobClientError("stale");
  }
  if (reply.reason === "cancel_not_allowed" && opKind === "cancel") {
    throw new BackgroundJobClientError("cancel_not_allowed");
  }
  if (
    reply.reason === "session_refreshed" &&
    opKind === "startGeocodeDataset"
  ) {
    throw new GeocodeStartRefusedError({ kind: "session_refreshed" });
  }
  const isAuth = reply.reason === "session" || reply.reason === "http";
  if (reply.status === 401 && isAuth) {
    throw new SessionExpiredError(`background_jobs/${opKind}`);
  }
  if (reply.reason === "session") {
    throw new BackgroundJobClientError("unavailable");
  }
  const forbidden =
    opKind === "byId" && reply.reason === "http" && reply.status === 403;
  throw new BackgroundJobClientError(forbidden ? "forbidden" : "transient");
}

async function _executeFencedOp(
  options: ScopedOp & Readonly<{ op: FencedOp }>,
): Promise<Exclude<JobReply, { kind: "failure" }>> {
  const { op, ticket, signal, canSend } = options;
  if (!_hasValidTarget(op)) {
    throw new BackgroundJobClientError("transient");
  }
  const reply = await (async () => {
    try {
      return await JobTransport.execute(op, ticket, signal, canSend);
    } catch {
      const current = JobSession.isCurrent(ticket.scope, ticket.revision);
      throw new BackgroundJobClientError(current ? "transient" : "stale");
    }
  })();
  const current = JobSession.isCurrent(ticket.scope, ticket.revision);
  if (reply.kind === "failure") {
    const isSessionAuth =
      reply.reason === "session" ||
      (reply.reason === "http" && reply.status === 401);
    if (!isSessionAuth && !current) {
      throw new BackgroundJobClientError("stale");
    }
    _mapFailureReply({ reply, opKind: op.kind });
  }
  if (!current) {
    throw new BackgroundJobClientError("stale");
  }
  return reply;
}

async function _runWithWebDeadline<Result>(
  options: ScopedOp &
    Readonly<{ operation: (signal: AbortSignal) => Promise<Result> }>,
): Promise<Result> {
  const { ticket, operation } = options;
  const deadline = new AbortController();
  const signal = options.signal
    ? AbortSignal.any([options.signal, deadline.signal])
    : deadline.signal;
  const timer = setTimeout(() => {
    deadline.abort();
  }, WEB_MUTATION_TIMEOUT_MS);
  try {
    // The SDK's session read cannot be interrupted. Stop waiting immediately
    // and pass the same signal to transport so a late read cannot send.
    return await runUntilAborted({
      signal,
      operation: () => {
        return operation(signal);
      },
    });
  } catch (error) {
    if (!signal.aborted) {
      throw error;
    }
    const current = JobSession.isCurrent(ticket.scope, ticket.revision);
    throw new BackgroundJobClientError(current ? "transient" : "stale");
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs one background job operation under the session ticket it was given and
 * turns every failure into a sanitized error. Used exclusively by
 * `BackgroundJobClient`.
 */
export const BackgroundJobFencedOps = {
  /**
   * Sends one operation, rejecting its result once the ticket is retired.
   * Malformed IDs are rejected before anything is sent.
   */
  execute: _executeFencedOp,

  /**
   * Runs a web mutation with a 45-second limit that also covers a session
   * read the SDK cannot interrupt. Nothing is sent after it gives up.
   */
  runWithWebDeadline: _runWithWebDeadline,
};
