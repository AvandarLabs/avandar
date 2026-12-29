import { GeocodeBatchPersistence } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchPersistence";
import { GeocodeDatasetReconciliation } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetReconciliation";
import {
  awaitRunOperation,
  collectResolvedAddressesFromRun,
  findEarliestPendingLevel,
  makeGeocodeDatasetResultFromRun,
  reportGeocodeRunProgress,
  saveGeocodeRunCheckpoint,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetRunHelpers";
import {
  makeGeocodeDatasetRunFromContext,
  reconcileResumedReservedHold,
  validateGeocodeRunPreconditions,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/runGeocodeDatasetHelpers";
import { runGeocodeLevel } from "@job-server/jobHandlers/geocodeDataset/runGeocodeLevel";
import {
  createGeocodeStoreError,
  DEFAULT_GEOCODE_RPC_TIMEOUT_MS,
} from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import { AbortRaceHelpers } from "@job-server/workLoop/AbortRaceHelpers/AbortRaceHelpers";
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

async function _awaitConfirmedReceiptLookupCount(
  run: GeocodeDatasetRun,
): Promise<{ aborted: true } | { aborted: false; lookupCount?: number }> {
  const pending = run.pendingReceiptLookupCount;
  run.pendingReceiptLookupCount = undefined;
  if (pending === undefined) {
    return { aborted: false };
  }
  const safePending = pending.then(
    (count) => {
      return typeof count === "number" &&
        Number.isSafeInteger(count) &&
        count >= 1
        ? count
        : undefined;
    },
    () => {
      return undefined;
    },
  );
  if (run.context.shutdownSignal.aborted) {
    return { aborted: true };
  }
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timedPending = Promise.race([
    safePending,
    new Promise<undefined>((resolve) => {
      timeoutId = setTimeout(() => {
        resolve(undefined);
      }, DEFAULT_GEOCODE_RPC_TIMEOUT_MS);
      timeoutId.unref?.();
    }),
  ]);
  try {
    const raced = await AbortRaceHelpers.awaitOrAbort({
      promise: timedPending,
      signal: run.context.shutdownSignal,
    });
    return raced.aborted
      ? { aborted: true }
      : { aborted: false, lookupCount: raced.value };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function _buildStaleOutcome(
  run: GeocodeDatasetRun,
): Promise<JobHandlerOutcome> {
  const raced = await awaitRunOperation({
    promise: run.store.inspect(),
    signal: run.context.shutdownSignal,
  });
  if (raced.aborted || raced.value.kind === "lost") {
    run.pendingReceiptLookupCount = undefined;
    return { status: "cancelled" };
  }
  if (raced.value.kind === "stale") {
    const confirmed = await _awaitConfirmedReceiptLookupCount(run);
    if (confirmed.aborted) {
      return { status: "cancelled" };
    }
    return _makeStaleFailureOutcome({
      run,
      counts: {
        ...raced.value,
        lookupCount: Math.max(
          raced.value.lookupCount,
          confirmed.lookupCount ?? 0,
        ),
      },
    });
  }
  run.pendingReceiptLookupCount = undefined;
  GeocodeDatasetReconciliation.reconcileGeocodeRunWithInspect({
    run,
    inspect: raced.value,
  });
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
    run.pendingReceiptLookupCount = undefined;
    return { status: "cancelled" };
  }
  if (levelOutcome === "stale") {
    return await _buildStaleOutcome(run);
  }
  if (
    levelOutcome === "reconciliationRequired" &&
    run.pendingReceiptLookupCount !== undefined
  ) {
    const confirmed = await _awaitConfirmedReceiptLookupCount(run);
    if (confirmed.aborted) {
      return { status: "cancelled" };
    }
    run.lookupCount = Math.max(run.lookupCount, confirmed.lookupCount ?? 0);
  } else {
    run.pendingReceiptLookupCount = undefined;
  }
  return _makeFailureOutcome({
    run,
    errorCode: STOP_ERROR_CODES[levelOutcome],
    result: makeGeocodeDatasetResultFromRun({ run }),
  });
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
  const reconciled =
    GeocodeDatasetReconciliation.reconcileGeocodeRunWithInspect({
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

async function _finishOrReplanAfterSweep(
  options: Readonly<{ run: GeocodeDatasetRun; replanCount: number }>,
): Promise<JobHandlerOutcome> {
  const { run, replanCount } = options;
  const totalChains = run.context.payload.chains.length;
  if (run.coveredByChainIndex.size >= totalChains) {
    return _finishSucceededRun({ run, includeAllowanceReason: true });
  }
  if (collectResolvedAddressesFromRun(run).length > 0) {
    if (replanCount >= MAX_REPLAN_PASSES) {
      throw createGeocodeStoreError("rpc_failed");
    }
    const writeStop =
      await GeocodeBatchPersistence.persistResolvedGeocodeChains(run);
    if (writeStop !== "ok") {
      return await _buildOutcomeForLevelStop({ run, levelOutcome: writeStop });
    }
    return _finishOrReplanAfterSweep({ run, replanCount: replanCount + 1 });
  }
  if (!run.didHitAllowance) {
    const earliestPendingLevel = findEarliestPendingLevel(run);
    if (
      earliestPendingLevel === undefined ||
      replanCount >= MAX_REPLAN_PASSES
    ) {
      throw createGeocodeStoreError("rpc_failed");
    }
    return _runLevelsFrom({
      run,
      level: earliestPendingLevel,
      replanCount: replanCount + 1,
    });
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
  const precheckOutcome = validateGeocodeRunPreconditions(options);
  if (precheckOutcome !== undefined) {
    return precheckOutcome;
  }
  const run = makeGeocodeDatasetRunFromContext(options);
  const initialOutcome = await _inspectInitialRun(run);
  if (initialOutcome !== undefined) {
    return initialOutcome;
  }
  const drainStop =
    await GeocodeBatchPersistence.drainPendingAcceptedBatches(run);
  if (drainStop !== undefined) {
    return await _buildOutcomeForLevelStop({ run, levelOutcome: drainStop });
  }
  const reservedStop = await reconcileResumedReservedHold(run);
  if (reservedStop !== undefined) {
    return await _buildOutcomeForLevelStop({
      run,
      levelOutcome: reservedStop,
    });
  }
  return _runLevelsFrom({ run, level: 0 });
}
