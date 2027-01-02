import { createServiceClient } from "@avandar/clients";
import { withLogger } from "@avandar/logger";
import { withQueryHooks } from "@avandar/query-hooks";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { BackgroundJobStartHelpers } from "$/platform/ipc/contracts/BackgroundJobStartHelpers";
import {
  JobTransport,
  JobUnavailableError,
  JobWakeError,
  SessionExpiredError,
} from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { getRefusalFromGeocodeChains } from "$/utils/geocoding/getRefusalFromGeocodeChains/getRefusalFromGeocodeChains";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { BackgroundJobFencedOps } from "@/clients/jobs/BackgroundJobClient/BackgroundJobFencedOps";
import { GeocodeStartRefusedError } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { ExpectedGeocodeBinding } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type { ScopedOp } from "@/clients/jobs/BackgroundJobClient/BackgroundJobFencedOps";
import type { ServiceClient } from "@avandar/clients";
import type { ILogger, WithLogger } from "@avandar/logger";
import type { WithQueryHooks } from "@avandar/query-hooks";

export type { ExpectedGeocodeBinding } from "$/platform/ipc/contracts/BackgroundJobContracts";

type JobIdParam = Readonly<{ jobId: BackgroundJob.Id }>;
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
/**
 * What a person agreed to send for lookup: their dataset's addresses and the
 * saved settings they agreed to. Build `expectedBinding` with
 * `createExpectedGeocodeBinding` from the save's own result, never from a
 * later read, which would hide a change made in another tab.
 */
export type StartGeocodeDatasetOptions = Readonly<{
  datasetId: Dataset.Id;
  chains: readonly GeocodeChain[];
  expectedBinding: ExpectedGeocodeBinding;
}>;

/**
 * The paid start operation exposed by `BackgroundJobClient` and
 * `forJobSession`. It has no query or mutation hook, because a hook would
 * keep the addresses in the mutation cache.
 *
 * A start can wait up to 45 seconds for the session before it is sent. Pass
 * `canSend` when the agreement behind it can end in that time, for example
 * because its window closes. It is asked right before the request is sent,
 * and nothing is sent when it returns false. A request already sent goes on.
 */
export type BackgroundJobStarts = {
  startGeocodeDataset: (
    options: StartGeocodeDatasetOptions & Pick<ScopedOp, "canSend">,
  ) => Promise<BackgroundJob.Id>;
};

/** Every operation of a scoped background job client. */
export type BackgroundJobClientOperations = BackgroundJobQueries &
  BackgroundJobMutations &
  BackgroundJobStarts;

/**
 * Copies the seven saved settings a start request is checked against out of
 * the settings a save returned. The timestamp keeps its original text and the
 * address columns keep their order. Use it when a person agrees, and keep the
 * result for the run they then start.
 */
export function createExpectedGeocodeBinding(
  binding: Readonly<ExpectedGeocodeBinding>,
): ExpectedGeocodeBinding {
  return BackgroundJobStartHelpers.copyExpectedBinding(binding);
}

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
  const snapshot = JobSession.getSnapshot();
  const ready = !JobSession.isTransitioning() && snapshot.state === "ready";
  if (!ready || snapshot.scope === undefined) {
    throw new BackgroundJobClientError("unavailable");
  }
  return _freezeTicket({ scope: snapshot.scope, revision: snapshot.revision });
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

async function _runGetById(
  options: ScopedJobOp,
): Promise<BackgroundJob.T | undefined> {
  const op = { kind: "byId" as const, jobId: options.jobId };
  const reply = await BackgroundJobFencedOps.execute({ ...options, op });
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
  const reply = await BackgroundJobFencedOps.execute({ ...options, op });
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

async function _executeCancel(options: ScopedJobOp): Promise<void> {
  const op = { kind: "cancel" as const, jobId: options.jobId };
  const reply = await BackgroundJobFencedOps.execute({ ...options, op });
  if (reply.kind !== "rpcAccepted") {
    throw new BackgroundJobClientError("transient");
  }
}

function _runCancel(options: ScopedJobOp): Promise<void> {
  return options.ticket.scope.platform === "web"
    ? UploadsInProgress.track(
        BackgroundJobFencedOps.runWithWebDeadline({
          ticket: options.ticket,
          signal: options.signal,
          operation: (signal) => {
            return _executeCancel({ ...options, signal });
          },
        }),
      )
    : _executeCancel(options);
}

async function _executeStart(
  options: ScopedOp & StartGeocodeDatasetOptions,
): Promise<BackgroundJob.Id> {
  const { ticket, signal, canSend } = options;
  const { datasetId, chains, expectedBinding } = options;
  const reply = await BackgroundJobFencedOps.execute({
    ticket,
    signal,
    canSend,
    op: {
      kind: "startGeocodeDataset",
      datasetId,
      chains,
      expectedBinding: createExpectedGeocodeBinding(expectedBinding),
    },
  });
  if (reply.kind === "startRefused") {
    const { hint, remaining } = reply;
    throw new GeocodeStartRefusedError(
      hint === "allowance_exceeded"
        ? { kind: hint, remainingLookups: remaining ?? undefined }
        : { kind: hint },
    );
  }
  if (reply.kind !== "started") {
    throw new BackgroundJobClientError("transient");
  }
  return reply.jobId as BackgroundJob.Id;
}

async function _runStart(
  options: ScopedOp & StartGeocodeDatasetOptions,
): Promise<BackgroundJob.Id> {
  const refusal = getRefusalFromGeocodeChains(options.chains);
  if (refusal !== undefined) {
    throw new GeocodeStartRefusedError({ kind: refusal });
  }
  return options.ticket.scope.platform === "web"
    ? BackgroundJobFencedOps.runWithWebDeadline({
        ticket: options.ticket,
        signal: options.signal,
        operation: (signal) => {
          return _executeStart({ ...options, signal });
        },
      })
    : _executeStart(options);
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
    const starts: BackgroundJobStarts = {
      startGeocodeDataset: async (options) => {
        const ticket = _captureReadyTicket();
        clientLogger
          .appendName("startGeocodeDataset")
          .log("Starting to find locations", {
            datasetId: options.datasetId,
            addressCount: options.chains.length,
          });
        return _runStart({ ...options, ticket });
      },
    };
    return withQueryHooks(
      { ...base, ...queries, ...mutations, ...starts },
      { queryFns: [], mutationFns: ["cancel", "wake"] },
    );
  });
}

const internalClient = _createBackgroundJobClient();

/**
 * Binds every background job operation to a pre-captured `JobTicket` and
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
    startGeocodeDataset: (options) => {
      return _runStart({ ...options, ticket: frozen, signal });
    },
  };
}

/**
 * Scoped domain client for background job reads, cancellation, wake, and
 * starting to find a dataset's locations.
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
  /**
   * Sends the agreed addresses and settings once and returns the job ID.
   *
   * This can spend the workspace's lookups, so it is never retried. Only
   * `GeocodeStartRefusedError` proves nothing started. After any other error,
   * including an abort, the run may exist: look for it among the unfinished
   * jobs, and never call this again without a new press.
   */
  startGeocodeDataset: internalClient.startGeocodeDataset,
};
