import { createServiceClient } from "@avandar/clients";
import { withLogger } from "@avandar/logger";
import { withQueryHooks } from "@avandar/query-hooks";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire";
import {
  JobTransport,
  JobUnavailableError,
  JobWakeError,
  SessionExpiredError,
} from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { ServiceClient } from "@avandar/clients";
import type { ILogger, WithLogger } from "@avandar/logger";
import type { WithQueryHooks } from "@avandar/query-hooks";

/**
 * Fixed domain failure kinds for `BackgroundJobClient` and `forJobSession`:
 * `unavailable` (session or network not ready), `stale` (ownership mismatch),
 * `forbidden` (authenticated by-ID 403), `cancel_not_allowed` (uniform cancel
 * RPC hint), and `transient` (transport, HTTP, validation, or parse errors).
 */
export type BackgroundJobErrorKind =
  | "unavailable"
  | "stale"
  | "forbidden"
  | "cancel_not_allowed"
  | "transient";

const ERROR_MESSAGES: Record<BackgroundJobErrorKind, string> = {
  unavailable: "Background job access is currently unavailable.",
  stale: "Background job session is no longer current.",
  forbidden: "Background job access was denied.",
  cancel_not_allowed: "Background job cannot be cancelled.",
  transient: "Background job request failed.",
};

/**
 * Sanitized domain error thrown by `BackgroundJobClient` and `forJobSession`
 * with a fixed `kind` and message omitting payloads, hints, URLs, and auth.
 */
export class BackgroundJobClientError extends Error {
  /** Fixed domain failure classification for client callers and hooks. */
  readonly kind: BackgroundJobErrorKind;
  constructor(kind: BackgroundJobErrorKind) {
    super(ERROR_MESSAGES[kind]);
    this.name = "BackgroundJobClientError";
    this.kind = kind;
  }
}

type JobIdParam = Readonly<{ jobId: BackgroundJob.Id }>;
type ScopedOp = Readonly<{ ticket: Readonly<JobTicket>; signal?: AbortSignal }>;
type ScopedJobOp = ScopedOp & JobIdParam;

/** Read operations exposed by `BackgroundJobClient` and `forJobSession`. */
export type BackgroundJobQueries = {
  getById: (params: JobIdParam) => Promise<BackgroundJob.T | undefined>;
  getUnfinishedForCurrentUser: () => Promise<BackgroundJob.T[]>;
};
/** Control mutations exposed by `BackgroundJobClient` and `forJobSession`. */
export type BackgroundJobMutations = {
  cancel: (params: JobIdParam) => Promise<void>;
  wake: () => Promise<void>;
};
/** Combined read and control operations for scoped background job clients. */
export type BackgroundJobClientOperations = BackgroundJobQueries &
  BackgroundJobMutations;

function _freezeTicket(ticket: Readonly<JobTicket>): JobTicket {
  const { scope } = ticket;
  const gen = scope.generation === 0 ? 0 : scope.generation;
  const base = { userId: scope.userId, generation: gen };
  const frozenScope =
    scope.platform === "desktop"
      ? Object.freeze({
          platform: "desktop" as const,
          ...base,
          mainGeneration: scope.mainGeneration === 0 ? 0 : scope.mainGeneration,
        })
      : Object.freeze({ platform: "web" as const, ...base });
  const revision = ticket.revision === 0 ? 0 : ticket.revision;
  return Object.freeze({ scope: frozenScope, revision });
}

function _captureReadyTicket(): JobTicket {
  const snap = JobSession.getSnapshot();
  const ready = !JobSession.isTransitioning() && snap.state === "ready";
  if (!ready || snap.scope === undefined) {
    throw new BackgroundJobClientError("unavailable");
  }
  return _freezeTicket({ scope: snap.scope, revision: snap.revision });
}

function _mapFailureReply(
  options: Readonly<{
    reply: Extract<JobReply, { kind: "failure" }>;
    opKind: "byId" | "unfinished" | "cancel";
  }>,
): never {
  const { reply, opKind } = options;
  if (reply.reason === "stale") {
    throw new BackgroundJobClientError("stale");
  }
  if (reply.reason === "cancel_not_allowed" && opKind === "cancel") {
    throw new BackgroundJobClientError("cancel_not_allowed");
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

function _parseJobRow(rawRow: unknown): BackgroundJob.T {
  const parsed = BackgroundJobParsers.DBReadSchema.safeParse(rawRow);
  if (!parsed.success) {
    throw new BackgroundJobClientError("transient");
  }
  try {
    return BackgroundJobParsers.fromDBReadToModelRead(parsed.data);
  } catch {
    throw new BackgroundJobClientError("transient");
  }
}

async function _executeFencedOp(
  options: ScopedOp & Readonly<{ op: Exclude<JobOp, { kind: "wake" }> }>,
): Promise<Exclude<JobReply, { kind: "failure" }>> {
  const { op, ticket, signal } = options;
  if (op.kind !== "unfinished" && !BackgroundJobWire.isValidUuid(op.jobId)) {
    throw new BackgroundJobClientError("transient");
  }
  let reply: JobReply;
  try {
    reply = await JobTransport.execute(op, ticket, signal);
  } catch {
    const current = JobSession.isCurrent(ticket.scope, ticket.revision);
    throw new BackgroundJobClientError(current ? "transient" : "stale");
  }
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

async function _runGetById(
  options: ScopedJobOp,
): Promise<BackgroundJob.T | undefined> {
  const op = { kind: "byId" as const, jobId: options.jobId };
  const reply = await _executeFencedOp({ ...options, op });
  if (reply.kind !== "rows" || reply.rows.length > 1) {
    throw new BackgroundJobClientError("transient");
  }
  if (reply.rows.length === 0) {
    return undefined;
  }
  const job = _parseJobRow(reply.rows[0]);
  if (job.id.toLowerCase() !== options.jobId.toLowerCase()) {
    throw new BackgroundJobClientError("transient");
  }
  return job;
}

async function _runGetUnfinished(
  options: ScopedOp,
): Promise<BackgroundJob.T[]> {
  const op = { kind: "unfinished" as const };
  const reply = await _executeFencedOp({ ...options, op });
  if (reply.kind !== "rows") {
    throw new BackgroundJobClientError("transient");
  }
  const owner = options.ticket.scope.userId.toLowerCase();
  const seenIds = new Set<string>();
  return reply.rows.map((row) => {
    const job = _parseJobRow(row);
    const id = job.id.toLowerCase();
    const validStatus = job.status === "queued" || job.status === "running";
    const wrongOwner = job.createdBy.toLowerCase() !== owner;
    if (wrongOwner || !validStatus || seenIds.has(id)) {
      throw new BackgroundJobClientError("transient");
    }
    seenIds.add(id);
    return job;
  });
}

async function _runCancel(options: ScopedJobOp): Promise<void> {
  const op = { kind: "cancel" as const, jobId: options.jobId };
  const reply = await _executeFencedOp({ ...options, op });
  if (reply.kind !== "rpcAccepted") {
    throw new BackgroundJobClientError("transient");
  }
}

async function _runWake(options: ScopedOp): Promise<void> {
  const { ticket, signal } = options;
  try {
    await JobTransport.wake(ticket, signal);
  } catch (caught: unknown) {
    if (caught instanceof JobUnavailableError) {
      throw new BackgroundJobClientError(caught.reason);
    }
    if (caught instanceof SessionExpiredError) {
      throw caught;
    }
    if (!JobSession.isCurrent(ticket.scope, ticket.revision)) {
      throw new BackgroundJobClientError("stale");
    }
    throw caught instanceof JobWakeError ? caught : new JobWakeError(0);
  }
  if (!JobSession.isCurrent(ticket.scope, ticket.revision)) {
    throw new BackgroundJobClientError("stale");
  }
}

function _createBackgroundJobMutations(
  clientLogger: ILogger,
): BackgroundJobMutations {
  return {
    cancel: async ({ jobId }) => {
      const ticket = _captureReadyTicket();
      clientLogger.appendName("cancel").log("Cancelling job");
      return _runCancel({ ticket, jobId });
    },
    wake: async () => {
      const ticket = _captureReadyTicket();
      clientLogger.appendName("wake").log("Waking job server");
      return _runWake({ ticket });
    },
  };
}

function _createBackgroundJobClient(): WithLogger<
  WithQueryHooks<
    ServiceClient<"BackgroundJobClient"> & BackgroundJobClientOperations,
    never,
    keyof BackgroundJobMutations
  >
> {
  const base = createServiceClient("BackgroundJobClient");
  return withLogger(base, (clientLogger) => {
    const queries: BackgroundJobQueries = {
      getById: async ({ jobId }) => {
        const ticket = _captureReadyTicket();
        clientLogger.appendName("getById").log("Reading job");
        return _runGetById({ ticket, jobId });
      },
      getUnfinishedForCurrentUser: async () => {
        const snap = JobSession.getSnapshot();
        if (snap.state === "signedOut" && !JobSession.isTransitioning()) {
          return [];
        }
        const ticket = _captureReadyTicket();
        clientLogger.appendName("unfinished").log("Reading unfinished jobs");
        return _runGetUnfinished({ ticket });
      },
    };
    const mutations = _createBackgroundJobMutations(clientLogger);
    return withQueryHooks(
      { ...base, ...queries, ...mutations },
      { queryFns: [], mutationFns: ["cancel", "wake"] },
    );
  });
}

const internalClient = _createBackgroundJobClient();

/**
 * Binds all four background job operations to a pre-captured `JobTicket` and
 * optional `AbortSignal` for async consumers.
 */
export function forJobSession(
  ticket: Readonly<JobTicket>,
  signal?: AbortSignal,
): BackgroundJobClientOperations {
  const frozen = _freezeTicket(ticket);
  return {
    getById: ({ jobId }) => {
      return _runGetById({ ticket: frozen, jobId, signal });
    },
    getUnfinishedForCurrentUser: () => {
      return _runGetUnfinished({ ticket: frozen, signal });
    },
    cancel: ({ jobId }) => {
      return _runCancel({ ticket: frozen, jobId, signal });
    },
    wake: () => {
      return _runWake({ ticket: frozen, signal });
    },
  };
}

/**
 * Scoped domain client for background job reads, cancellation, and wake.
 * Direct calls capture the active `JobSession` ticket synchronously. Async
 * consumers capture a ticket up front and call `forJobSession`.
 */
export const BackgroundJobClient = {
  /** Returns the service client name used to prefix background job keys. */
  getClientName: internalClient.getClientName,
  /** Reads one visible background job by ID, or `undefined` when absent. */
  getById: internalClient.getById,
  /** Lists the signed-in user's unfinished jobs, or `[]` when signed out. */
  getUnfinishedForCurrentUser: internalClient.getUnfinishedForCurrentUser,
  /** Requests cancellation of a background job through the cancel RPC. */
  cancel: internalClient.cancel,
  /** Wakes the background job server for the active authenticated session. */
  wake: internalClient.wake,
};
