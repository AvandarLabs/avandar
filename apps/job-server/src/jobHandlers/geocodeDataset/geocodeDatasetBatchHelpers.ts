/**
 * Claim-fenced dispatch and idempotent settlement helpers shared by
 * `runGeocodeLevel` and `runGeocodeDataset`.
 */
import { isGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import {
  awaitRunOperation,
  reportGeocodeRunProgress,
  saveGeocodeRunCheckpoint,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetRunHelpers";
import { isValidGeocodeBatchId } from "@job-server/jobHandlers/geocodeDataset/geocodeValidationHelpers/geocodeValidationHelpers";
import type {
  AuthorizedBatchSubmitResult,
  GeocodeBatchRecord,
  GeocodeDatasetRun,
  GeocodeLevelOutcome,
  GeocodeStoreSettleOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

type DispatchOutcome =
  | { kind: "accepted"; batch: GeocodeBatchRecord }
  | {
      kind: "stop";
      outcome: Exclude<GeocodeLevelOutcome, "completed" | "allowanceReached">;
    };

type RecordAcceptedOptions = {
  run: GeocodeDatasetRun;
  submissionId: string;
  batchId: string;
  deadlineAt: string;
  lookupCount: number;
  texts: readonly string[];
};

function _decodeTextRefs(
  options: Readonly<{ run: GeocodeDatasetRun; textRefs: readonly number[] }>,
): string[] | undefined {
  const texts: string[] = [];
  const allFound = options.textRefs.every((ref) => {
    const text = options.run.dictionary.textByRef.get(ref);
    if (text === undefined) {
      return false;
    }
    texts.push(text);
    return true;
  });
  return allFound ? texts : undefined;
}

function _recordAcceptedInMemory(
  options: Readonly<RecordAcceptedOptions>,
): GeocodeBatchRecord {
  const { run, submissionId, batchId, deadlineAt, lookupCount, texts } =
    options;
  run.lookupCount = lookupCount;
  run.submissions = run.submissions.map((sub) => {
    if (sub.submissionId !== submissionId) {
      return sub;
    }
    return { ...sub, status: "accepted", providerBatchId: batchId, deadlineAt };
  });
  const batch: GeocodeBatchRecord = {
    submissionId,
    batchId,
    texts: [...texts],
    deadlineAt,
    retryUsed: false,
  };
  run.activeBatches = [
    ...run.activeBatches.filter((entry) => {
      return entry.submissionId !== submissionId;
    }),
    batch,
  ];
  return batch;
}

async function _inspectAcceptedFallback(
  options: Readonly<{
    run: GeocodeDatasetRun;
    submissionId: string;
    batchId: string;
  }>,
): Promise<GeocodeStoreSettleOutcome | "cancelled"> {
  const { run, submissionId, batchId } = options;
  try {
    const inspected = await awaitRunOperation({
      promise: run.store.inspect(),
      signal: run.context.shutdownSignal,
    });
    if (inspected.aborted || inspected.value.kind === "lost") {
      return "cancelled";
    }
    if (inspected.value.kind === "stale") {
      return { kind: "stale" };
    }
    const matched = inspected.value.submissions.find((sub) => {
      return (
        sub.submissionId === submissionId &&
        sub.status === "accepted" &&
        sub.providerBatchId === batchId &&
        sub.deadlineAt !== undefined
      );
    });
    if (matched === undefined) {
      return { kind: "geocoding_reconciliation_required" };
    }
    return {
      kind: "accepted",
      batchId,
      deadlineAt: matched.deadlineAt!,
      lookupCount: inspected.value.lookupCount,
    };
  } catch {
    return { kind: "geocoding_reconciliation_required" };
  }
}

async function _settleWithOneRetry(
  options: Readonly<{
    run: GeocodeDatasetRun;
    submissionId: string;
    verdict: "accepted" | "refused";
    batchId?: string;
  }>,
): Promise<GeocodeStoreSettleOutcome | "cancelled"> {
  const { run, submissionId, verdict, batchId } = options;
  const invokeSettle = () => {
    return awaitRunOperation({
      promise: run.store.settle({ submissionId, verdict, batchId }),
      signal: run.context.shutdownSignal,
    });
  };
  try {
    const first = await invokeSettle();
    return first.aborted ? "cancelled" : first.value;
  } catch {
    if (run.context.shutdownSignal.aborted) {
      return "cancelled";
    }
    if (!(await reportGeocodeRunProgress(run))) {
      return "cancelled";
    }
  }
  try {
    const second = await invokeSettle();
    return second.aborted ? "cancelled" : second.value;
  } catch {
    if (run.context.shutdownSignal.aborted) {
      return "cancelled";
    }
    if (verdict === "accepted" && batchId !== undefined) {
      return _inspectAcceptedFallback({ run, submissionId, batchId });
    }
    return { kind: "geocoding_reconciliation_required" };
  }
}

async function _settleAcceptedDispatch(
  options: Readonly<{
    run: GeocodeDatasetRun;
    submissionId: string;
    batchId: string;
    texts: readonly string[];
  }>,
): Promise<DispatchOutcome> {
  const { run, submissionId, batchId, texts } = options;
  const settled = await _settleWithOneRetry({
    run,
    submissionId,
    verdict: "accepted",
    batchId,
  });
  if (settled === "cancelled" || settled.kind === "lost") {
    run.pendingReceiptLookupCount = undefined;
    return { kind: "stop", outcome: "cancelled" };
  }
  if (settled.kind === "stale") {
    return { kind: "stop", outcome: "stale" };
  }
  if (settled.kind !== "accepted" || settled.batchId !== batchId) {
    return { kind: "stop", outcome: "reconciliationRequired" };
  }
  run.pendingReceiptLookupCount = undefined;
  const batch = _recordAcceptedInMemory({
    run,
    submissionId,
    batchId: settled.batchId,
    deadlineAt: settled.deadlineAt,
    lookupCount: settled.lookupCount,
    texts,
  });
  const saved = await saveGeocodeRunCheckpoint(run);
  return saved === "cancelled"
    ? { kind: "stop", outcome: "cancelled" }
    : { kind: "accepted", batch };
}

async function _settleRefusedDispatch(
  options: Readonly<{ run: GeocodeDatasetRun; submissionId: string }>,
): Promise<DispatchOutcome> {
  const settled = await _settleWithOneRetry({
    run: options.run,
    submissionId: options.submissionId,
    verdict: "refused",
  });
  if (settled === "cancelled" || settled.kind === "lost") {
    return { kind: "stop", outcome: "cancelled" };
  }
  if (settled.kind === "stale") {
    return { kind: "stop", outcome: "stale" };
  }
  return settled.kind === "refused"
    ? { kind: "stop", outcome: "providerUnavailable" }
    : { kind: "stop", outcome: "reconciliationRequired" };
}

async function _settleAmbiguousDispatch(
  options: Readonly<{ run: GeocodeDatasetRun; submissionId: string }>,
): Promise<DispatchOutcome> {
  const { run, submissionId } = options;
  try {
    const settled = await awaitRunOperation({
      promise: run.store.settle({ submissionId, verdict: "ambiguous" }),
      signal: run.context.shutdownSignal,
    });
    if (settled.aborted || settled.value.kind === "lost") {
      return { kind: "stop", outcome: "cancelled" };
    }
    if (settled.value.kind === "stale") {
      return { kind: "stop", outcome: "stale" };
    }
    if (settled.value.kind === "accepted") {
      run.lookupCount = settled.value.lookupCount;
    }
  } catch {
    if (run.context.shutdownSignal.aborted) {
      return { kind: "stop", outcome: "cancelled" };
    }
  }
  return { kind: "stop", outcome: "reconciliationRequired" };
}

async function _invokeAuthorizedSubmit(
  options: Readonly<{
    run: GeocodeDatasetRun;
    submissionId: string;
    texts: readonly string[];
  }>,
): Promise<{ submitted?: AuthorizedBatchSubmitResult; error?: unknown }> {
  const submitAuthorized = options.run.dependencies.submitAuthorized!;
  try {
    const submitted = await submitAuthorized({
      submissionId: options.submissionId,
      request: {
        texts: [...options.texts],
        countryCode: options.run.context.payload.countryCode,
        language: options.run.context.payload.language,
        signal: options.run.context.shutdownSignal,
      },
    });
    return { submitted };
  } catch (error) {
    return { error };
  }
}

function _settleDispatchAttempt(
  options: Readonly<{
    run: GeocodeDatasetRun;
    submissionId: string;
    texts: readonly string[];
    attempt: { submitted?: AuthorizedBatchSubmitResult; error?: unknown };
  }>,
): Promise<DispatchOutcome> {
  const { run, submissionId, texts, attempt } = options;
  if (
    attempt.submitted !== undefined &&
    isValidGeocodeBatchId(attempt.submitted.batchId)
  ) {
    run.pendingReceiptLookupCount = attempt.submitted.confirmedLookupCount;
    return _settleAcceptedDispatch({
      run,
      submissionId,
      batchId: attempt.submitted.batchId,
      texts,
    });
  }
  const isCertifiedNonAcceptance =
    isGeocodeBatchProviderError(attempt.error) &&
    (attempt.error.classification === "refused" ||
      attempt.error.classification === "not_dispatched");
  return isCertifiedNonAcceptance
    ? _settleRefusedDispatch({ run, submissionId })
    : _settleAmbiguousDispatch({ run, submissionId });
}

/**
 * Dispatches one freshly authorized batch through
 * `dependencies.submitAuthorized`, awaits progress immediately after the
 * response, settles the ledger idempotently, and mirrors the accepted batch
 * checkpoint before polling.
 *
 * Called by `runGeocodeLevel` and `runGeocodeDataset`.
 */
export async function dispatchAndSettleAuthorizedBatch(
  options: Readonly<{
    run: GeocodeDatasetRun;
    submissionId: string;
    textRefs: readonly number[];
  }>,
): Promise<DispatchOutcome> {
  const { run, submissionId, textRefs } = options;
  if (run.context.shutdownSignal.aborted) {
    return { kind: "stop", outcome: "cancelled" };
  }
  if (run.dependencies.submitAuthorized === undefined) {
    return { kind: "stop", outcome: "providerUnavailable" };
  }
  const texts = _decodeTextRefs({ run, textRefs });
  if (texts === undefined) {
    return { kind: "stop", outcome: "reconciliationRequired" };
  }
  const attempt = await _invokeAuthorizedSubmit({ run, submissionId, texts });
  if (run.context.shutdownSignal.aborted) {
    return { kind: "stop", outcome: "cancelled" };
  }
  if (!(await reportGeocodeRunProgress(run))) {
    return { kind: "stop", outcome: "cancelled" };
  }
  return _settleDispatchAttempt({ run, submissionId, texts, attempt });
}
