/**
 * Precondition checks, initial run construction, and resumed-hold recovery
 * helpers used exclusively by `runGeocodeDataset`.
 */
import { dispatchAndSettleAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/dispatchAndSettleAuthorizedBatch";
import {
  GeocodeBatchPersistence,
  authorizeGeocodeSubmission,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchPersistence";
import {
  makeGeocodeTextDictionaryFromChains,
  refreshGeocodeRunInspect,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetRunHelpers";
import type {
  GeocodeDatasetDependencies,
  GeocodeDatasetPayload,
  GeocodeDatasetRun,
  GeocodeDatasetState,
  GeocodeLevelOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type {
  JobHandlerContext,
  JobHandlerOutcome,
} from "@job-server/jobHandlers/JobHandler.types";

type StopLevelOutcome = Exclude<
  GeocodeLevelOutcome,
  "completed" | "allowanceReached"
>;

async function _dispatchAndPollReservedBatch(
  options: Readonly<{
    run: GeocodeDatasetRun;
    submissionId: string;
    textRefs: readonly number[];
  }>,
): Promise<StopLevelOutcome | undefined> {
  const dispatched = await dispatchAndSettleAuthorizedBatch(options);
  if (dispatched.kind === "stop") {
    return dispatched.outcome;
  }
  const polled = await GeocodeBatchPersistence.pollAndPersistAcceptedBatch({
    run: options.run,
    batch: dispatched.batch,
  });
  return polled === "ok" ? undefined : polled;
}

/**
 * Validates shutdown, job ownership, and scoped store availability before
 * inspecting a `geocode_dataset` run. Returns a terminal outcome when a
 * precondition fails, or `undefined` to proceed.
 *
 * Called by `runGeocodeDataset`.
 */
export function validateGeocodeRunPreconditions(
  options: Readonly<{
    context: JobHandlerContext<GeocodeDatasetPayload, GeocodeDatasetState>;
    dependencies: GeocodeDatasetDependencies;
  }>,
): JobHandlerOutcome | undefined {
  const { context, dependencies } = options;
  if (context.shutdownSignal.aborted) {
    return { status: "cancelled" };
  }
  if (
    context.payload.datasetId !== context.job.datasetId ||
    context.payload.workspaceId !== context.job.workspaceId
  ) {
    dependencies.logger.error(
      { jobId: context.job.id, errorCode: "invalid_payload" },
      "Rejecting dataset geocoding payload that does not match job ownership.",
    );
    return { status: "failed", errorCode: "invalid_payload" };
  }
  if (context.geocodeStore === undefined) {
    dependencies.logger.error(
      { jobId: context.job.id, errorCode: "geocoding_store_unavailable" },
      "Dataset geocoding run is missing its claim-scoped store.",
    );
    return { status: "failed", errorCode: "geocoding_store_unavailable" };
  }
  return undefined;
}

/**
 * Constructs the initial mutable `GeocodeDatasetRun` state from the claimed
 * job handler context and injected dependencies.
 *
 * Called by `runGeocodeDataset`.
 */
export function makeGeocodeDatasetRunFromContext(
  options: Readonly<{
    context: JobHandlerContext<GeocodeDatasetPayload, GeocodeDatasetState>;
    dependencies: GeocodeDatasetDependencies;
  }>,
): GeocodeDatasetRun {
  const { context, dependencies } = options;
  return {
    context,
    store: context.geocodeStore!,
    dependencies,
    dictionary: makeGeocodeTextDictionaryFromChains(context.payload.chains),
    resultsByText: new Map(Object.entries(context.state.resultsByText)),
    coveredByChainIndex: new Map(),
    submissions: [],
    activeBatches: context.state.batches.map((batch) => {
      return { ...batch, texts: [...batch.texts] };
    }),
    lookupCount: 0,
    level: 0,
    didHitAllowance: false,
  };
}

/**
 * Reconciles a resumed non-level-0 `reserved` submission before restarting the
 * level sweep, returning a stop outcome when execution cannot continue.
 *
 * Called by `runGeocodeDataset`.
 */
export async function reconcileResumedReservedHold(
  run: GeocodeDatasetRun,
): Promise<StopLevelOutcome | undefined> {
  const reserved = run.submissions.find((sub) => {
    return sub.status === "reserved";
  });
  if (reserved === undefined || reserved.level === 0) {
    return undefined;
  }
  run.level = reserved.level;
  const authorized = await authorizeGeocodeSubmission({
    run,
    submissionId: reserved.submissionId,
  });
  if (authorized.kind === "stop") {
    return authorized.outcome;
  }
  if (authorized.kind === "refresh") {
    const refreshed = await refreshGeocodeRunInspect(run);
    return refreshed === "ok" ? undefined : refreshed;
  }
  return _dispatchAndPollReservedBatch({
    run,
    submissionId: authorized.submissionId,
    textRefs: authorized.textRefs,
  });
}
