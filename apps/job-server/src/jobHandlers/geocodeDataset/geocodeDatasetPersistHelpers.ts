/**
 * Claim-fenced submission authorization, batch polling, and chunked provider
 * upsert helpers shared by `runGeocodeLevel` and `runGeocodeDataset`.
 */
import { getPendingAcceptedBatches } from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetReconciliationHelpers";
import {
  awaitRunOperation,
  collectResolvedAddressesFromRun,
  MAX_GEOCODE_WRITE_CHUNK_SIZE,
  refreshGeocodeRunInspect,
  reportGeocodeRunProgress,
  saveGeocodeRunCheckpoint,
} from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetRunHelpers";
import { pollGeocodeBatch } from "@job-server/jobHandlers/geocodeDataset/pollGeocodeBatch/pollGeocodeBatch";
import type {
  GeocodeLookupResult,
  ResolvedGeocodeAddress,
} from "$/utils/geocoding/geocodeResolution.types";
import type {
  GeocodeBatchRecord,
  GeocodeDatasetRun,
  GeocodeLevelOutcome,
  GeocodeStoreAuthorizeOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { PendingAcceptedBatch } from "@job-server/jobHandlers/geocodeDataset/geocodeDatasetReconciliationHelpers";

/** Outcome of attempting to authorize one reserved submission for dispatch. */
export type AuthorizeSubmissionStep =
  | { kind: "dispatch"; submissionId: string; textRefs: number[] }
  | { kind: "refresh" }
  | {
      kind: "stop";
      outcome: Exclude<GeocodeLevelOutcome, "completed" | "allowanceReached">;
    };

type DrainStopOutcome = Exclude<
  GeocodeLevelOutcome,
  "completed" | "allowanceReached"
>;

type PersistedWriteOutcome =
  | "ok"
  | "cancelled"
  | "stale"
  | "reconciliationRequired";

type PollAndPersistOutcome = PersistedWriteOutcome | "providerUnavailable";

async function _drainPendingEntryAtIndex(
  options: Readonly<{
    run: GeocodeDatasetRun;
    entries: readonly PendingAcceptedBatch[];
    index: number;
  }>,
): Promise<DrainStopOutcome | undefined> {
  const { run, entries, index } = options;
  if (index >= entries.length) {
    return undefined;
  }
  const entry = entries[index]!;
  run.level = entry.level;
  const polled = await pollAndPersistAcceptedBatch({
    run,
    batch: entry.batch,
  });
  if (polled !== "ok") {
    return polled;
  }
  return _drainPendingEntryAtIndex({ run, entries, index: index + 1 });
}

function _chunkAddresses(
  addresses: readonly ResolvedGeocodeAddress[],
): ResolvedGeocodeAddress[][] {
  const chunkCount = Math.ceil(addresses.length / MAX_GEOCODE_WRITE_CHUNK_SIZE);
  return Array.from({ length: chunkCount }, (_unused, index) => {
    const start = index * MAX_GEOCODE_WRITE_CHUNK_SIZE;
    return addresses.slice(start, start + MAX_GEOCODE_WRITE_CHUNK_SIZE);
  });
}

async function _writeChunkAtIndex(
  options: Readonly<{
    run: GeocodeDatasetRun;
    chunks: ReadonlyArray<readonly ResolvedGeocodeAddress[]>;
    index: number;
  }>,
): Promise<"ok" | "cancelled" | "stale"> {
  const { run, chunks, index } = options;
  if (index >= chunks.length) {
    return "ok";
  }
  if (!(await reportGeocodeRunProgress(run))) {
    return "cancelled";
  }
  const raced = await awaitRunOperation({
    promise: run.store.upsertProviderResults(chunks[index]!),
    signal: run.context.shutdownSignal,
  });
  if (raced.aborted || raced.value.kind === "lost") {
    return "cancelled";
  }
  if (raced.value.kind === "stale") {
    return "stale";
  }
  return _writeChunkAtIndex({ run, chunks, index: index + 1 });
}

async function _persistPolledResults(
  options: Readonly<{
    run: GeocodeDatasetRun;
    batch: Readonly<GeocodeBatchRecord>;
    results: readonly GeocodeLookupResult[];
  }>,
): Promise<PersistedWriteOutcome> {
  const { run, batch, results } = options;
  results.forEach((entry) => {
    run.resultsByText.set(entry.text, entry);
  });
  // Save complete validated results before removing the pending batch record.
  if ((await saveGeocodeRunCheckpoint(run)) === "cancelled") {
    return "cancelled";
  }
  const writeOutcome = await persistResolvedGeocodeChains(run);
  if (writeOutcome !== "ok") {
    return writeOutcome;
  }
  run.activeBatches = run.activeBatches.filter((entry) => {
    return entry.submissionId !== batch.submissionId;
  });
  return await saveGeocodeRunCheckpoint(run);
}

function _mapAuthorizeOutcome(
  raced:
    | { aborted: true }
    | { aborted: false; value: GeocodeStoreAuthorizeOutcome },
): AuthorizeSubmissionStep {
  if (raced.aborted || raced.value.kind === "lost") {
    return { kind: "stop", outcome: "cancelled" };
  }
  if (raced.value.kind === "stale") {
    return { kind: "stop", outcome: "stale" };
  }
  if (raced.value.kind === "geocoding_reconciliation_required") {
    return { kind: "stop", outcome: "reconciliationRequired" };
  }
  if (raced.value.kind === "refresh") {
    return { kind: "refresh" };
  }
  return {
    kind: "dispatch",
    submissionId: raced.value.submissionId,
    textRefs: raced.value.textRefs,
  };
}

/**
 * Persists every currently resolvable uncovered chain in chunks of at most
 * `MAX_GEOCODE_WRITE_CHUNK_SIZE` with a progress check before each chunk, then
 * refreshes authoritative covered counts from the scoped store.
 *
 * Called by `runGeocodeLevel`, `runGeocodeDataset`, and
 * `pollAndPersistAcceptedBatch`.
 */
export async function persistResolvedGeocodeChains(
  run: GeocodeDatasetRun,
): Promise<PersistedWriteOutcome> {
  const resolved = collectResolvedAddressesFromRun(run);
  if (resolved.length === 0) {
    return "ok";
  }
  const chunks = _chunkAddresses(resolved);
  const writeStatus = await _writeChunkAtIndex({ run, chunks, index: 0 });
  if (writeStatus !== "ok") {
    return writeStatus;
  }
  const inspectStatus = await refreshGeocodeRunInspect(run);
  if (inspectStatus !== "ok") {
    return inspectStatus;
  }
  return (await reportGeocodeRunProgress(run)) ? "ok" : "cancelled";
}

/**
 * Polls one accepted batch under its original deadline, saves complete
 * validated lookup results before removing the pending batch, and persists
 * newly resolved chains in chunks.
 *
 * Called by `runGeocodeLevel` and `runGeocodeDataset`.
 */
export async function pollAndPersistAcceptedBatch(
  options: Readonly<{
    run: GeocodeDatasetRun;
    batch: Readonly<GeocodeBatchRecord>;
  }>,
): Promise<PollAndPersistOutcome> {
  const { run, batch } = options;
  const provider = run.dependencies.provider;
  if (provider === undefined) {
    return "providerUnavailable";
  }
  const outcome = await pollGeocodeBatch({
    batch,
    provider,
    store: run.store,
    shutdownSignal: run.context.shutdownSignal,
    checkStillRunning: () => {
      return reportGeocodeRunProgress(run);
    },
    sleep: run.dependencies.sleep,
    now: run.dependencies.now,
  });
  if (run.context.shutdownSignal.aborted || outcome.kind === "cancelled") {
    return "cancelled";
  }
  if (outcome.kind === "stale") {
    return "stale";
  }
  if (outcome.kind === "failed") {
    return "providerUnavailable";
  }
  return _persistPolledResults({ run, batch, results: outcome.results });
}

/**
 * Persists any already-resolved chains from validated cached results, then
 * drains all pending `accepted` batches across levels in ascending
 * `sequenceNo` order before fresh reservations can run.
 *
 * Called by `runGeocodeDataset` after initial inspect and by
 * `runGeocodeLevel` at the start of each level iteration.
 */
export async function drainPendingAcceptedBatches(
  run: GeocodeDatasetRun,
): Promise<DrainStopOutcome | undefined> {
  const writeStop = await persistResolvedGeocodeChains(run);
  if (writeStop !== "ok") {
    return writeStop;
  }
  const pending = getPendingAcceptedBatches(run);
  return _drainPendingEntryAtIndex({ run, entries: pending, index: 0 });
}

/**
 * Awaits progress and authorizes one reserved submission for a single provider
 * POST, inspecting the ledger first on transport loss so a committed dispatch
 * fails closed without a replay.
 *
 * Called by `runGeocodeLevel` and `runGeocodeDataset`.
 */
export async function authorizeGeocodeSubmission(
  options: Readonly<{ run: GeocodeDatasetRun; submissionId: string }>,
): Promise<AuthorizeSubmissionStep> {
  const { run, submissionId } = options;
  if (!(await reportGeocodeRunProgress(run))) {
    return { kind: "stop", outcome: "cancelled" };
  }
  try {
    const raced = await awaitRunOperation({
      promise: run.store.authorize({
        submissionId,
        dailyCeiling: run.dependencies.dailyLookupCeiling,
      }),
      signal: run.context.shutdownSignal,
    });
    return _mapAuthorizeOutcome(raced);
  } catch (error) {
    const inspected = await refreshGeocodeRunInspect(run);
    if (inspected !== "ok") {
      return { kind: "stop", outcome: inspected };
    }
    throw error;
  }
}
