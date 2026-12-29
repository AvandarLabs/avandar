import { MAX_CHAIN_LEVELS } from "$/utils/geocoding/geocoding.constants";
import { dispatchAndSettleAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetBatchHelpers";
import {
  authorizeGeocodeSubmission,
  persistResolvedGeocodeChains,
  pollAndPersistAcceptedBatch,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetPersistHelpers";
import {
  getPendingAcceptedBatchesForLevel,
  reconcileGeocodeRunWithInspect,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetReconciliationHelpers";
import {
  awaitRunOperation,
  makeGeocodeDatasetResultFromRun,
  makeGeocodeTextDictionaryFromChains,
  refreshGeocodeRunInspect,
  saveGeocodeRunCheckpoint,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetRunHelpers";
import { runGeocodeLevel } from "@job-server/jobHandlers/geocodeDataset/runGeocodeLevel";
import type {
  GeocodeBatchRecord,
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

function _outcomeForLevelStop(
  options: Readonly<{
    run: Readonly<GeocodeDatasetRun>;
    levelOutcome: StopLevelOutcome;
  }>,
): JobHandlerOutcome {
  const { run, levelOutcome } = options;
  if (levelOutcome === "cancelled") {
    return { status: "cancelled" };
  }
  const errorCodes: Record<Exclude<StopLevelOutcome, "cancelled">, string> = {
    dailyCapacityReached: "daily_capacity_reached",
    providerUnavailable: "provider_unavailable",
    reconciliationRequired: "geocoding_reconciliation_required",
    stale: "geocoding_settings_changed",
  };
  const errorCode = errorCodes[levelOutcome];
  const result = makeGeocodeDatasetResultFromRun({ run });
  if (!run.context.shutdownSignal.aborted) {
    run.dependencies.logger.info(
      { jobId: run.context.job.id, level: run.level, errorCode, ...result },
      "Stopping dataset geocoding run.",
    );
  }
  return { status: "failed", errorCode, result };
}

function _validatePreconditions(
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

function _buildInitialRun(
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

async function _inspectInitialRun(
  run: GeocodeDatasetRun,
): Promise<JobHandlerOutcome | undefined> {
  const initialInspect = await awaitRunOperation({
    promise: run.store.inspect(),
    signal: run.context.shutdownSignal,
  });
  if (initialInspect.aborted || initialInspect.value.kind === "lost") {
    return { status: "cancelled" };
  }
  if (initialInspect.value.kind === "stale") {
    return _outcomeForLevelStop({ run, levelOutcome: "stale" });
  }
  const reconciled = reconcileGeocodeRunWithInspect({
    run,
    inspect: initialInspect.value,
    initialState: run.context.state,
  });
  if (reconciled === "reconciliationRequired") {
    return _outcomeForLevelStop({
      run,
      levelOutcome: "reconciliationRequired",
    });
  }
  if (run.coveredByChainIndex.size >= run.context.payload.chains.length) {
    return {
      status: "succeeded",
      result: makeGeocodeDatasetResultFromRun({ run }),
    };
  }
  if (
    run.dependencies.provider === undefined ||
    run.dependencies.submitAuthorized === undefined
  ) {
    return _outcomeForLevelStop({ run, levelOutcome: "providerUnavailable" });
  }
  return undefined;
}

async function _drainPendingBatchesList(
  options: Readonly<{
    run: GeocodeDatasetRun;
    batches: readonly GeocodeBatchRecord[];
    index: number;
  }>,
): Promise<StopLevelOutcome | undefined> {
  const { run, batches, index } = options;
  if (index >= batches.length) {
    return undefined;
  }
  const polled = await pollAndPersistAcceptedBatch({
    run,
    batch: batches[index]!,
  });
  if (polled !== "ok") {
    return polled;
  }
  return _drainPendingBatchesList({ run, batches, index: index + 1 });
}

async function _drainAcceptedBelowLevel(
  options: Readonly<{
    run: GeocodeDatasetRun;
    level: number;
    stopBeforeLevel: number;
  }>,
): Promise<StopLevelOutcome | undefined> {
  const { run, level, stopBeforeLevel } = options;
  if (level >= stopBeforeLevel) {
    return undefined;
  }
  run.level = level;
  const batches = getPendingAcceptedBatchesForLevel(run);
  const pollStop = await _drainPendingBatchesList({ run, batches, index: 0 });
  if (pollStop !== undefined) {
    return pollStop;
  }
  const writeStop = await persistResolvedGeocodeChains(run);
  if (writeStop !== "ok") {
    return writeStop;
  }
  return _drainAcceptedBelowLevel({ run, level: level + 1, stopBeforeLevel });
}

async function _dispatchAndPollReservedBatch(
  options: Readonly<{
    run: GeocodeDatasetRun;
    submissionId: string;
    textRefs: readonly number[];
  }>,
): Promise<JobHandlerOutcome | undefined> {
  const dispatched = await dispatchAndSettleAuthorizedBatch(options);
  if (dispatched.kind === "stop") {
    return _outcomeForLevelStop({
      run: options.run,
      levelOutcome: dispatched.outcome,
    });
  }
  const polled = await pollAndPersistAcceptedBatch({
    run: options.run,
    batch: dispatched.batch,
  });
  return polled === "ok"
    ? undefined
    : _outcomeForLevelStop({ run: options.run, levelOutcome: polled });
}

async function _reconcileResumedReservedHold(
  run: GeocodeDatasetRun,
): Promise<JobHandlerOutcome | undefined> {
  const reserved = run.submissions.find((sub) => {
    return sub.status === "reserved";
  });
  if (reserved === undefined || reserved.level === 0) {
    return undefined;
  }
  const drainStop = await _drainAcceptedBelowLevel({
    run,
    level: 0,
    stopBeforeLevel: reserved.level,
  });
  if (drainStop !== undefined) {
    return _outcomeForLevelStop({ run, levelOutcome: drainStop });
  }
  run.level = reserved.level;
  const authorized = await authorizeGeocodeSubmission({
    run,
    submissionId: reserved.submissionId,
  });
  if (authorized.kind === "stop") {
    return _outcomeForLevelStop({ run, levelOutcome: authorized.outcome });
  }
  if (authorized.kind === "refresh") {
    const refreshed = await refreshGeocodeRunInspect(run);
    return refreshed === "ok"
      ? undefined
      : _outcomeForLevelStop({ run, levelOutcome: refreshed });
  }
  return _dispatchAndPollReservedBatch({
    run,
    submissionId: authorized.submissionId,
    textRefs: authorized.textRefs,
  });
}

async function _runLevelsFrom(
  options: Readonly<{ run: GeocodeDatasetRun; level: number }>,
): Promise<JobHandlerOutcome> {
  const { run, level } = options;
  if (run.context.shutdownSignal.aborted) {
    return { status: "cancelled" };
  }
  if (
    level >= MAX_CHAIN_LEVELS ||
    run.coveredByChainIndex.size >= run.context.payload.chains.length
  ) {
    return {
      status: "succeeded",
      result: makeGeocodeDatasetResultFromRun({
        run,
        includeAllowanceReason: true,
      }),
    };
  }
  run.level = level;
  const levelOutcome = await runGeocodeLevel(run);
  if (levelOutcome !== "completed" && levelOutcome !== "allowanceReached") {
    return _outcomeForLevelStop({ run, levelOutcome });
  }
  if (levelOutcome === "allowanceReached") {
    run.didHitAllowance = true;
  }
  run.level = level + 1;
  if ((await saveGeocodeRunCheckpoint(run)) === "cancelled") {
    return { status: "cancelled" };
  }
  return _runLevelsFrom({ run, level: level + 1 });
}

/**
 * Runs a claim-fenced `geocode_dataset` background job across fallback levels
 * `0 -> 1 -> 2`, reconciling authoritative submission ledger state first and
 * stopping immediately on cancellation, ownership loss, or quota limits.
 *
 * Called by the `geocode_dataset` job handler registered in the job server.
 */
export async function runGeocodeDataset(
  options: Readonly<{
    context: JobHandlerContext<GeocodeDatasetPayload, GeocodeDatasetState>;
    dependencies: GeocodeDatasetDependencies;
  }>,
): Promise<JobHandlerOutcome> {
  const precheckOutcome = _validatePreconditions(options);
  if (precheckOutcome !== undefined) {
    return precheckOutcome;
  }
  const run = _buildInitialRun(options);
  const initialOutcome = await _inspectInitialRun(run);
  if (initialOutcome !== undefined) {
    return initialOutcome;
  }
  const reservedOutcome = await _reconcileResumedReservedHold(run);
  if (reservedOutcome !== undefined) {
    return reservedOutcome;
  }
  return _runLevelsFrom({ run, level: 0 });
}
