import { GeocodeDatasetReconciliation } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetReconciliation";
import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import { AbortRaceHelpers } from "@job-server/workLoop/AbortRaceHelpers/AbortRaceHelpers";
/**
 * Pure and claim-fenced helper functions shared by `runGeocodeDataset`,
 * `runGeocodeLevel`, `dispatchAndSettleAuthorizedBatch`, and
 * `GeocodeBatchPersistence` for dictionary derivation, candidate
 * planning, checkpointing, progress reporting, and result counting.
 */
import { makeGeocodeOutcomeFromChainAndResults } from "$/utils/geocoding/makeGeocodeOutcomeFromChainAndResults/makeGeocodeOutcomeFromChainAndResults";
import type {
  GeocodeLookupResult,
  ResolvedGeocodeAddress,
} from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  GeocodeDatasetResult,
  GeocodeDatasetRun,
  GeocodeDatasetState,
  GeocodeTextDictionary,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type {
  GeocodeStoreError,
  GeocodeStoreErrorCode,
} from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";

/** Maximum number of resolved rows written in one provider upsert call. */
export const MAX_GEOCODE_WRITE_CHUNK_SIZE = 1_000;

const ALLOWLISTED_STORE_CODES: ReadonlySet<string> =
  new Set<GeocodeStoreErrorCode>([
    "aborted",
    "timeout",
    "invalid_response",
    "rpc_failed",
    "location_invalid",
  ]);

function _collectFirstLookupRefSet(
  run: Readonly<GeocodeDatasetRun>,
): Set<number> {
  const firstLookupRefs = new Set<number>();
  run.context.payload.chains.forEach((chain, chainIndex) => {
    if (run.coveredByChainIndex.has(chainIndex)) {
      return;
    }
    const firstText = chain.levels[0]?.text;
    const firstRef =
      firstText === undefined
        ? undefined
        : run.dictionary.refByText.get(firstText);
    if (firstRef !== undefined) {
      firstLookupRefs.add(firstRef);
    }
  });
  return firstLookupRefs;
}

function _buildCheckpointState(
  run: Readonly<GeocodeDatasetRun>,
): GeocodeDatasetState {
  const resultsRecord: Record<string, GeocodeLookupResult> = Object.fromEntries(
    run.resultsByText.entries(),
  );
  return {
    level: run.level,
    batches: run.activeBatches.map((batch) => {
      return { ...batch, texts: [...batch.texts] };
    }),
    resultsByText: resultsRecord,
  };
}

function _buildSanitizedStoreError(error: unknown): GeocodeStoreError {
  if (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    ALLOWLISTED_STORE_CODES.has(error.code)
  ) {
    return createGeocodeStoreError(error.code as GeocodeStoreErrorCode);
  }
  return createGeocodeStoreError("rpc_failed");
}

/**
 * Derives the immutable text reference dictionary from a job payload's chains
 * in `(chainIndex, levelPosition)` order, matching SQL `min(flat_ordinal)`.
 *
 * Called by `runGeocodeDataset` at run start.
 */
export function makeGeocodeTextDictionaryFromChains(
  chains: readonly GeocodeChain[],
): GeocodeTextDictionary {
  const refByText = new Map<string, number>();
  const textByRef = new Map<number, string>();
  const levelsByRef = new Map<number, Set<number>>();
  let flatOrdinal = 0;
  chains.forEach((chain) => {
    chain.levels.forEach((entry) => {
      const existingRef = refByText.get(entry.text);
      const textRef = existingRef ?? flatOrdinal;
      if (existingRef === undefined) {
        refByText.set(entry.text, textRef);
        textByRef.set(textRef, entry.text);
      }
      const levels = levelsByRef.get(textRef) ?? new Set<number>();
      levels.add(entry.level);
      levelsByRef.set(textRef, levels);
      flatOrdinal += 1;
    });
  });
  return { refByText, textByRef, levelsByRef };
}

/**
 * Computes the terminal `GeocodeDatasetResult` counts strictly from
 * authoritative covered chain records and accepted ledger lookup totals.
 *
 * Called by `runGeocodeDataset` when constructing succeeded or failed outcomes.
 */
export function makeGeocodeDatasetResultFromRun(
  options: Readonly<{
    run: Readonly<GeocodeDatasetRun>;
    includeAllowanceReason?: boolean;
  }>,
): GeocodeDatasetResult {
  let foundCount = 0;
  let notFoundCount = 0;
  options.run.coveredByChainIndex.forEach((covered) => {
    if (covered.status === "found") {
      foundCount += 1;
    } else {
      notFoundCount += 1;
    }
  });
  const totalChains = options.run.context.payload.chains.length;
  const remainingCount = Math.max(
    0,
    totalChains - options.run.coveredByChainIndex.size,
  );
  const base: GeocodeDatasetResult = {
    foundCount,
    notFoundCount,
    lookupCount: options.run.lookupCount,
    remainingCount,
  };
  if (
    options.includeAllowanceReason &&
    options.run.didHitAllowance &&
    remainingCount > 0
  ) {
    return { ...base, stoppedReason: "allowance_reached" };
  }
  return base;
}

const CHAIN_LEVELS = [0, 1, 2] as const;

function _chainNeedsLevel(
  options: Readonly<{
    run: Readonly<GeocodeDatasetRun>;
    chainIndex: number;
    targetLevel: number;
  }>,
): boolean {
  const { run, chainIndex, targetLevel } = options;
  if (run.coveredByChainIndex.has(chainIndex)) {
    return false;
  }
  const chain = run.context.payload.chains[chainIndex]!;
  const outcome = makeGeocodeOutcomeFromChainAndResults({
    chain,
    resultsByText: run.resultsByText,
  });
  if (outcome.kind !== "needsLookup") {
    return false;
  }
  const matchingEntry = chain.levels.find((entry) => {
    return entry.text === outcome.text;
  });
  return matchingEntry?.level === targetLevel;
}

/**
 * Returns the earliest fallback level (`0`, `1`, or `2`) that still has an
 * uncovered chain needing a provider lookup, or `undefined` when none remain.
 *
 * Called by `runGeocodeDataset` after exhausting a level sweep to replan
 * earlier-level chains uncovered by a mid-run manual clear.
 */
export function findEarliestPendingLevel(
  run: Readonly<GeocodeDatasetRun>,
): number | undefined {
  return CHAIN_LEVELS.find((targetLevel) => {
    return run.context.payload.chains.some((_chain, chainIndex) => {
      return _chainNeedsLevel({ run, chainIndex, targetLevel });
    });
  });
}

/**
 * Collects distinct canonical text references needed next at `run.level`,
 * placing texts that serve as an uncovered chain's first lookup ahead of pure
 * fallbacks in stable order.
 *
 * Called by `runGeocodeLevel`.
 */
export function collectPendingLevelTextRefs(
  run: Readonly<GeocodeDatasetRun>,
): number[] {
  const firstLookupRefs = _collectFirstLookupRefSet(run);
  const firstRefs: number[] = [];
  const fallbackRefs: number[] = [];
  const seen = new Set<number>();
  run.context.payload.chains.forEach((chain, chainIndex) => {
    if (run.coveredByChainIndex.has(chainIndex)) {
      return;
    }
    const outcome = makeGeocodeOutcomeFromChainAndResults({
      chain,
      resultsByText: run.resultsByText,
    });
    if (outcome.kind !== "needsLookup") {
      return;
    }
    const matchingEntry = chain.levels.find((entry) => {
      return entry.text === outcome.text;
    });
    if (matchingEntry === undefined || matchingEntry.level !== run.level) {
      return;
    }
    const textRef = run.dictionary.refByText.get(outcome.text);
    if (textRef === undefined || seen.has(textRef)) {
      return;
    }
    seen.add(textRef);
    if (firstLookupRefs.has(textRef)) {
      firstRefs.push(textRef);
    } else {
      fallbackRefs.push(textRef);
    }
  });
  return [...firstRefs, ...fallbackRefs];
}

/**
 * Collects all uncovered chains that now match a confirmed final `found` or
 * `not_found` address using `run.resultsByText`.
 *
 * Called by `GeocodeBatchPersistence` before chunked provider writes.
 */
export function collectResolvedAddressesFromRun(
  run: Readonly<GeocodeDatasetRun>,
): ResolvedGeocodeAddress[] {
  const resolved: ResolvedGeocodeAddress[] = [];
  run.context.payload.chains.forEach((chain, chainIndex) => {
    if (run.coveredByChainIndex.has(chainIndex)) {
      return;
    }
    const outcome = makeGeocodeOutcomeFromChainAndResults({
      chain,
      resultsByText: run.resultsByText,
    });
    if (outcome.kind === "resolved") {
      resolved.push(outcome.address);
    }
  });
  return resolved;
}

/**
 * Races an awaited store or context operation against `signal`, swallowing
 * late rejections after abort and sanitizing live errors.
 *
 * Called by `runGeocodeDataset`, `runGeocodeLevel`,
 * `geocodeDatasetRunHelpers`, `dispatchAndSettleAuthorizedBatch`, and
 * `GeocodeBatchPersistence`.
 */
export async function awaitRunOperation<T>(
  options: Readonly<{ promise: Promise<T>; signal: AbortSignal }>,
): Promise<{ aborted: true } | { aborted: false; value: T }> {
  if (options.signal.aborted) {
    void options.promise.then(
      () => {},
      () => {},
    );
    return { aborted: true };
  }
  try {
    const raced = await AbortRaceHelpers.awaitOrAbort(options);
    if (raced.aborted || options.signal.aborted) {
      return { aborted: true };
    }
    return { aborted: false, value: raced.value };
  } catch (error) {
    if (options.signal.aborted) {
      return { aborted: true };
    }
    throw _buildSanitizedStoreError(error);
  }
}

/**
 * Reports current covered progress to the work loop, returning `false` if the
 * run aborted or lost ownership.
 *
 * Called at every required progress boundary across `runGeocodeLevel`,
 * `dispatchAndSettleAuthorizedBatch`, and `GeocodeBatchPersistence`.
 */
export async function reportGeocodeRunProgress(
  run: Readonly<GeocodeDatasetRun>,
): Promise<boolean> {
  const raced = await awaitRunOperation({
    promise: run.context.reportProgress({
      current: run.coveredByChainIndex.size,
      total: run.context.payload.chains.length,
    }),
    signal: run.context.shutdownSignal,
  });
  return !raced.aborted && raced.value;
}

/**
 * Persists the current in-memory checkpoint state through `context.saveState`,
 * stopping cleanly as `"cancelled"` on abort.
 *
 * Called by `runGeocodeDataset`, `dispatchAndSettleAuthorizedBatch`, and
 * `GeocodeBatchPersistence`.
 */
export async function saveGeocodeRunCheckpoint(
  run: Readonly<GeocodeDatasetRun>,
): Promise<"ok" | "cancelled"> {
  const raced = await awaitRunOperation({
    promise: run.context.saveState(_buildCheckpointState(run)),
    signal: run.context.shutdownSignal,
  });
  return raced.aborted ? "cancelled" : "ok";
}

/**
 * Inspects authoritative covered rows and ledger submissions from the scoped
 * store and reconciles `run` in place.
 *
 * Called by `runGeocodeDataset`, `runGeocodeLevel`, and
 * `GeocodeBatchPersistence`.
 */
export async function refreshGeocodeRunInspect(
  run: GeocodeDatasetRun,
): Promise<"ok" | "cancelled" | "stale" | "reconciliationRequired"> {
  const raced = await awaitRunOperation({
    promise: run.store.inspect(),
    signal: run.context.shutdownSignal,
  });
  if (raced.aborted || raced.value.kind === "lost") {
    return "cancelled";
  }
  if (raced.value.kind === "stale") {
    return "stale";
  }
  return GeocodeDatasetReconciliation.reconcileGeocodeRunWithInspect({
    run,
    inspect: raced.value,
  });
}
