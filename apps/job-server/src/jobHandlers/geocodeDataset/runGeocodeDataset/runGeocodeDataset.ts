import { dispatchAndSettleAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetBatchHelpers";
import {
  authorizeGeocodeSubmission,
  drainPendingAcceptedBatches,
  persistResolvedGeocodeChains,
  pollAndPersistAcceptedBatch,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetPersistHelpers";
import { reconcileGeocodeRunWithInspect } from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetReconciliationHelpers";
import {
  awaitRunOperation,
  findEarliestPendingLevel,
  makeGeocodeDatasetResultFromRun,
  makeGeocodeTextDictionaryFromChains,
  refreshGeocodeRunInspect,
  reportGeocodeRunProgress,
  saveGeocodeRunCheckpoint,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetRunHelpers";
import { runGeocodeLevel } from "@job-server/jobHandlers/geocodeDataset/runGeocodeLevel";
import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import { MAX_CHAIN_LEVELS } from "$/utils/geocoding/geocoding.constants";
import type {
  GeocodeDatasetDependencies,
  GeocodeDatasetPayload,
  GeocodeDatasetResult,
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

type StaleInspectCounts = {
  foundCount: number;
  notFoundCount: number;
  lookupCount: number;
};

const MAX_REPLAN_PASSES = 3;

const STOP_ERROR_CODES: Record<
  Exclude<StopLevelOutcome, "cancelled" | "stale">,
  string
> = {
  dailyCapacityReached: "daily_capacity_reached",
  providerUnavailable: "provider_unavailable",
  reconciliationRequired: "geocoding_reconciliation_required",
};

function _makeFailureOutcome(
  options: Readonly<{
    run: Readonly<GeocodeDatasetRun>;
    errorCode: string;
    result: GeocodeDatasetResult;
  }>,
): JobHandlerOutcome {
  const { run, errorCode, result } = options;
  if (!run.context.shutdownSignal.aborted) {
    run.dependencies.logger.info(
      { jobId: run.context.job.id, level: run.level, errorCode, ...result },
      "Stopping dataset geocoding run.",
    );
  }
  return { status: "failed", errorCode, result };
}

function _makeStaleFailureOutcome(
  options: Readonly<{
    run: Readonly<GeocodeDatasetRun>;
    counts: Readonly<StaleInspectCounts>;
  }>,
): JobHandlerOutcome {
  const { foundCount, notFoundCount, lookupCount } = options.counts;
  const remainingCount = Math.max(
    0,
    options.run.context.payload.chains.length - foundCount - notFoundCount,
  );
  return _makeFailureOutcome({
    run: options.run,
    errorCode: "geocoding_settings_changed",
    result: { foundCount, notFoundCount, lookupCount, remainingCount },
  });
}

async function _buildStaleOutcome(
  run: GeocodeDatasetRun,
): Promise<JobHandlerOutcome> {
  const raced = await awaitRunOperation({
    promise: run.store.inspect(),
    signal: run.context.shutdownSignal,
  });
  if (raced.aborted || raced.value.kind === "lost") {
    return { status: "cancelled" };
  }
  if (raced.value.kind === "stale") {
    return _makeStaleFailureOutcome({ run, counts: raced.value });
  }
  reconcileGeocodeRunWithInspect({ run, inspect: raced.value });
  return _makeFailureOutcome({
    run,
    errorCode: "geocoding_settings_changed",
    result: makeGeocodeDatasetResultFromRun({ run }),
  });
}

async function _buildOutcomeForLevelStop(
  options: Readonly<{ run: GeocodeDatasetRun; levelOutcome: StopLevelOutcome }>,
): Promise<JobHandlerOutcome> {
  const { run, levelOutcome } = options;
  if (levelOutcome === "cancelled") {
    return { status: "cancelled" };
  }
  if (levelOutcome === "stale") {
    return await _buildStaleOutcome(run);
  }
  return _makeFailureOutcome({
    run,
    errorCode: STOP_ERROR_CODES[levelOutcome],
    result: makeGeocodeDatasetResultFromRun({ run }),
  });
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

async function _finishSucceededRun(
  options: Readonly<{
    run: GeocodeDatasetRun;
    includeAllowanceReason?: boolean;
  }>,
): Promise<JobHandlerOutcome> {
  if (!(await reportGeocodeRunProgress(options.run))) {
    return { status: "cancelled" };
  }
  return {
    status: "succeeded",
    result: makeGeocodeDatasetResultFromRun(options),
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
    return _makeStaleFailureOutcome({ run, counts: initialInspect.value });
  }
  const reconciled = reconcileGeocodeRunWithInspect({
    run,
    inspect: initialInspect.value,
    initialState: run.context.state,
  });
  if (reconciled === "reconciliationRequired") {
    return await _buildOutcomeForLevelStop({
      run,
      levelOutcome: "reconciliationRequired",
    });
  }
  if (run.coveredByChainIndex.size >= run.context.payload.chains.length) {
    return _finishSucceededRun({ run });
  }
  if (
    run.dependencies.provider === undefined ||
    run.dependencies.submitAuthorized === undefined
  ) {
    return await _buildOutcomeForLevelStop({
      run,
      levelOutcome: "providerUnavailable",
    });
  }
  return undefined;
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
    return await _buildOutcomeForLevelStop({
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
    : await _buildOutcomeForLevelStop({
        run: options.run,
        levelOutcome: polled,
      });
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
  run.level = reserved.level;
  const authorized = await authorizeGeocodeSubmission({
    run,
    submissionId: reserved.submissionId,
  });
  if (authorized.kind === "stop") {
    return await _buildOutcomeForLevelStop({
      run,
      levelOutcome: authorized.outcome,
    });
  }
  if (authorized.kind === "refresh") {
    const refreshed = await refreshGeocodeRunInspect(run);
    return refreshed === "ok"
      ? undefined
      : await _buildOutcomeForLevelStop({ run, levelOutcome: refreshed });
  }
  return _dispatchAndPollReservedBatch({
    run,
    submissionId: authorized.submissionId,
    textRefs: authorized.textRefs,
  });
}

async function _finishOrReplanAfterSweep(
  options: Readonly<{ run: GeocodeDatasetRun; replanCount: number }>,
): Promise<JobHandlerOutcome> {
  const { run, replanCount } = options;
  const totalChains = run.context.payload.chains.length;
  if (run.coveredByChainIndex.size < totalChains) {
    const writeStop = await persistResolvedGeocodeChains(run);
    if (writeStop !== "ok") {
      return await _buildOutcomeForLevelStop({ run, levelOutcome: writeStop });
    }
    if (run.coveredByChainIndex.size < totalChains && !run.didHitAllowance) {
      const earliestPendingLevel = findEarliestPendingLevel(run);
      if (earliestPendingLevel !== undefined) {
        if (replanCount >= MAX_REPLAN_PASSES) {
          throw createGeocodeStoreError("rpc_failed");
        }
        return _runLevelsFrom({
          run,
          level: earliestPendingLevel,
          replanCount: replanCount + 1,
        });
      }
    }
  }
  return _finishSucceededRun({ run, includeAllowanceReason: true });
}

async function _runLevelsFrom(
  options: Readonly<{
    run: GeocodeDatasetRun;
    level: number;
    replanCount?: number;
  }>,
): Promise<JobHandlerOutcome> {
  const { run, level } = options;
  const replanCount = options.replanCount ?? 0;
  if (run.context.shutdownSignal.aborted) {
    return { status: "cancelled" };
  }
  if (run.coveredByChainIndex.size >= run.context.payload.chains.length) {
    return _finishSucceededRun({ run, includeAllowanceReason: true });
  }
  if (level >= MAX_CHAIN_LEVELS) {
    return _finishOrReplanAfterSweep({ run, replanCount });
  }
  run.level = level;
  const levelOutcome = await runGeocodeLevel(run);
  if (levelOutcome !== "completed" && levelOutcome !== "allowanceReached") {
    return await _buildOutcomeForLevelStop({ run, levelOutcome });
  }
  if (levelOutcome === "allowanceReached") {
    run.didHitAllowance = true;
  }
  run.level = level + 1;
  if ((await saveGeocodeRunCheckpoint(run)) === "cancelled") {
    return { status: "cancelled" };
  }
  return _runLevelsFrom({ run, level: level + 1, replanCount });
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
  const drainStop = await drainPendingAcceptedBatches(run);
  if (drainStop !== undefined) {
    return await _buildOutcomeForLevelStop({ run, levelOutcome: drainStop });
  }
  const reservedOutcome = await _reconcileResumedReservedHold(run);
  if (reservedOutcome !== undefined) {
    return reservedOutcome;
  }
  return _runLevelsFrom({ run, level: 0 });
}
