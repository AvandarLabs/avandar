import { dispatchAndSettleAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetBatchHelpers";
import {
  authorizeGeocodeSubmission,
  persistResolvedGeocodeChains,
  pollAndPersistAcceptedBatch,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetPersistHelpers";
import { getPendingAcceptedBatchesForLevel } from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetReconciliationHelpers";
import {
  awaitRunOperation,
  collectPendingLevelTextRefs,
  refreshGeocodeRunInspect,
  reportGeocodeRunProgress,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetRunHelpers";
import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import type {
  GeocodeBatchRecord,
  GeocodeDatasetRun,
  GeocodeLevelOutcome,
  GeocodeStoreReserveOutcome,
  GeocodeSubmissionRecord,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const MAX_CONSECUTIVE_REFRESHES = 10;

type PlanOrAuthorizeStep =
  | { kind: "continue" }
  | { kind: "refresh" }
  | { kind: "stop"; outcome: GeocodeLevelOutcome };

type ReserveSubmissionStep =
  | { kind: "submission"; submissionId: string }
  | { kind: "refresh" }
  | { kind: "stop"; outcome: GeocodeLevelOutcome };

function _findExistingReservedForLevel(
  run: Readonly<GeocodeDatasetRun>,
): GeocodeSubmissionRecord | undefined {
  return run.submissions.find((sub) => {
    return sub.status === "reserved" && sub.level === run.level;
  });
}

function _mapReserveOutcome(
  raced:
    | { aborted: true }
    | { aborted: false; value: GeocodeStoreReserveOutcome },
): ReserveSubmissionStep {
  if (raced.aborted || raced.value.kind === "lost") {
    return { kind: "stop", outcome: "cancelled" };
  }
  if (raced.value.kind === "stale") {
    return { kind: "stop", outcome: "stale" };
  }
  if (raced.value.kind === "geocoding_reconciliation_required") {
    return { kind: "stop", outcome: "reconciliationRequired" };
  }
  if (raced.value.kind === "daily_capacity_reached") {
    return { kind: "stop", outcome: "dailyCapacityReached" };
  }
  if (raced.value.kind === "allowance_reached") {
    return { kind: "stop", outcome: "allowanceReached" };
  }
  if (raced.value.kind === "refresh") {
    return { kind: "refresh" };
  }
  return { kind: "submission", submissionId: raced.value.submissionId };
}

async function _resumePendingBatches(
  options: Readonly<{
    run: GeocodeDatasetRun;
    batches: readonly GeocodeBatchRecord[];
    index: number;
  }>,
): Promise<GeocodeLevelOutcome | undefined> {
  const { run, batches, index } = options;
  if (index >= batches.length) {
    return undefined;
  }
  const outcome = await pollAndPersistAcceptedBatch({
    run,
    batch: batches[index]!,
  });
  if (outcome !== "ok") {
    return outcome;
  }
  return _resumePendingBatches({ run, batches, index: index + 1 });
}

async function _reserveOrReuseSubmission(
  options: Readonly<{
    run: GeocodeDatasetRun;
    pendingRefs: readonly number[];
  }>,
): Promise<ReserveSubmissionStep> {
  const { run, pendingRefs } = options;
  const existingReserved = _findExistingReservedForLevel(run);
  if (existingReserved !== undefined) {
    return { kind: "submission", submissionId: existingReserved.submissionId };
  }
  if (!(await reportGeocodeRunProgress(run))) {
    return { kind: "stop", outcome: "cancelled" };
  }
  const raced = await awaitRunOperation({
    promise: run.store.reserve({
      level: run.level,
      textRefs: pendingRefs,
      dailyCeiling: run.dependencies.dailyLookupCeiling,
    }),
    signal: run.context.shutdownSignal,
  });
  return _mapReserveOutcome(raced);
}

async function _executeOneBatchStep(
  options: Readonly<{
    run: GeocodeDatasetRun;
    pendingRefs: readonly number[];
  }>,
): Promise<PlanOrAuthorizeStep> {
  const acquired = await _reserveOrReuseSubmission(options);
  if (acquired.kind !== "submission") {
    return acquired;
  }
  const authorized = await authorizeGeocodeSubmission({
    run: options.run,
    submissionId: acquired.submissionId,
  });
  if (authorized.kind !== "dispatch") {
    return authorized;
  }
  const dispatched = await dispatchAndSettleAuthorizedBatch({
    run: options.run,
    submissionId: authorized.submissionId,
    textRefs: authorized.textRefs,
  });
  if (dispatched.kind === "stop") {
    return dispatched;
  }
  const polled = await pollAndPersistAcceptedBatch({
    run: options.run,
    batch: dispatched.batch,
  });
  return polled === "ok"
    ? { kind: "continue" }
    : { kind: "stop", outcome: polled };
}

async function _continueAfterBatchStep(
  options: Readonly<{
    run: GeocodeDatasetRun;
    step: PlanOrAuthorizeStep;
    refreshCount: number;
  }>,
): Promise<GeocodeLevelOutcome> {
  const { run, step, refreshCount } = options;
  if (step.kind === "stop") {
    return step.outcome;
  }
  if (step.kind === "refresh") {
    if (refreshCount >= MAX_CONSECUTIVE_REFRESHES) {
      throw createGeocodeStoreError("rpc_failed");
    }
    const refreshed = await refreshGeocodeRunInspect(run);
    if (refreshed !== "ok") {
      return refreshed;
    }
    return _runLevelLoop({ run, refreshCount: refreshCount + 1 });
  }
  return _runLevelLoop({ run, refreshCount: 0 });
}

async function _runLevelLoop(
  options: Readonly<{ run: GeocodeDatasetRun; refreshCount: number }>,
): Promise<GeocodeLevelOutcome> {
  const { run, refreshCount } = options;
  if (run.context.shutdownSignal.aborted) {
    return "cancelled";
  }
  const pendingBatches = getPendingAcceptedBatchesForLevel(run);
  const resumedStop = await _resumePendingBatches({
    run,
    batches: pendingBatches,
    index: 0,
  });
  if (resumedStop !== undefined) {
    return resumedStop;
  }
  const writeStop = await persistResolvedGeocodeChains(run);
  if (writeStop !== "ok") {
    return writeStop;
  }
  if (run.coveredByChainIndex.size >= run.context.payload.chains.length) {
    return "completed";
  }
  const pendingRefs = collectPendingLevelTextRefs(run);
  if (
    pendingRefs.length === 0 &&
    _findExistingReservedForLevel(run) === undefined
  ) {
    return "completed";
  }
  const step = await _executeOneBatchStep({ run, pendingRefs });
  return _continueAfterBatchStep({ run, step, refreshCount });
}

/**
 * Executes one fallback level (`0`, `1`, or `2`) of a `geocode_dataset` run:
 * resumes accepted batches for this level, persists already-resolvable chains,
 * reserves and authorizes one batch at a time, and persists confirmed results.
 *
 * Called by `runGeocodeDataset` in strict level order `0 -> 1 -> 2`.
 */
export function runGeocodeLevel(
  run: GeocodeDatasetRun,
): Promise<GeocodeLevelOutcome> {
  return _runLevelLoop({ run, refreshCount: 0 });
}
