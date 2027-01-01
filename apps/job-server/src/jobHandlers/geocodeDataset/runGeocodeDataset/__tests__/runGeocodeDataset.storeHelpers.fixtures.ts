import { makeGeocodeOutcomeFromChainAndResults } from "$/utils/geocoding/makeGeocodeOutcomeFromChainAndResults/makeGeocodeOutcomeFromChainAndResults";
import type {
  GeocodeLookupResult,
  ResolvedGeocodeAddress,
} from "$/utils/geocoding/geocodeResolution.types";
/**
 * Pure dictionary, quota, and settlement helpers backing the in-memory
 * compare-and-set fake `GeocodeDatasetStore` used in `runGeocodeDataset` tests.
 */
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  GeocodeSettlementOutcome,
  GeocodeSettlementVerdict,
  GeocodeStoreClaimReadRetryOutcome,
  GeocodeStoreUpsertOutcome,
  GeocodeSubmissionRecord,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

/** Stored address row inside the in-memory dataset location table. */
export type FakeAddressRow = {
  addressKey: string;
  status: "found" | "not_found";
  source: "provider" | "manual";
  latitude?: number;
  longitude?: number;
  label?: string;
};

/** Dictionary derived from payload chains for the in-memory fake ledger. */
export type FakeDictEntry = {
  refByText: Map<string, number>;
  textByRef: Map<number, string>;
};

/** Mutable ledger accounting slice updated during settlement. */
export type FakeLedgerCounters = {
  submissions: GeocodeSubmissionRecord[];
  dailyUsed: number;
  monthlyUsed: number;
  usageCharges: number;
};

type FakeCoverageInput = {
  chains: readonly GeocodeChain[];
  addressesByKey: ReadonlyMap<string, FakeAddressRow>;
  submissions: readonly GeocodeSubmissionRecord[];
  savedResultsByText: ReadonlyMap<string, GeocodeLookupResult>;
  dict: FakeDictEntry;
};

type SettleSubInput = {
  counters: FakeLedgerCounters;
  sub: GeocodeSubmissionRecord;
  batchId?: string;
};

/** Builds the SQL-equivalent `min(flat_ordinal)` dictionary for fake stores. */
export function makeFakeDictionaryFromChains(
  chains: readonly GeocodeChain[],
): FakeDictEntry {
  const refByText = new Map<string, number>();
  const textByRef = new Map<number, string>();
  let ordinal = 0;
  chains.forEach((chain) => {
    chain.levels.forEach((entry) => {
      if (!refByText.has(entry.text)) {
        refByText.set(entry.text, ordinal);
        textByRef.set(ordinal, entry.text);
      }
      ordinal += 1;
    });
  });
  return { refByText, textByRef };
}

function _collectAcceptedRefSet(
  submissions: readonly GeocodeSubmissionRecord[],
): Set<number> {
  return new Set(
    submissions.flatMap((sub) => {
      return sub.status === "accepted" ? sub.textRefs : [];
    }),
  );
}

type HasFailedPriorLevelsOptions = {
  chain: GeocodeChain;
  position: number;
  acceptedRefs: ReadonlySet<number>;
  savedResultsByText: ReadonlyMap<string, GeocodeLookupResult>;
  dict: FakeDictEntry;
};

function _hasFailedPriorLevels(
  options: Readonly<HasFailedPriorLevelsOptions>,
): boolean {
  if (options.position === 0) {
    return true;
  }
  const priorLevels = options.chain.levels.slice(0, options.position);
  const allAccepted = priorLevels.every((prior) => {
    const priorRef = options.dict.refByText.get(prior.text);
    return priorRef !== undefined && options.acceptedRefs.has(priorRef);
  });
  if (!allAccepted) {
    return false;
  }
  const resolved = makeGeocodeOutcomeFromChainAndResults({
    chain: { ...options.chain, levels: priorLevels },
    resultsByText: options.savedResultsByText,
  });
  return (
    resolved.kind === "resolved" && resolved.address.status === "not_found"
  );
}

/** Computes eligible uncovered text refs per level and first-lookup refs. */
export function makeFakeRefCoverage(options: Readonly<FakeCoverageInput>): {
  uncoveredByLevel: Map<number, Set<number>>;
  firstRefs: Set<number>;
} {
  const uncoveredByLevel = new Map<number, Set<number>>([
    [0, new Set()],
    [1, new Set()],
    [2, new Set()],
  ]);
  const firstRefs = new Set<number>();
  const acceptedRefs = _collectAcceptedRefSet(options.submissions);
  options.chains.forEach((chain) => {
    if (options.addressesByKey.has(chain.addressKey)) {
      return;
    }
    chain.levels.forEach((entry, position) => {
      const ref = options.dict.refByText.get(entry.text);
      if (ref === undefined) {
        return;
      }
      if (position === 0) {
        firstRefs.add(ref);
      }
      if (
        _hasFailedPriorLevels({
          chain,
          position,
          acceptedRefs,
          savedResultsByText: options.savedResultsByText,
          dict: options.dict,
        })
      ) {
        uncoveredByLevel.get(entry.level)?.add(ref);
      }
    });
  });
  return { uncoveredByLevel, firstRefs };
}

/** Sums held lookup counts across unsettled submissions. */
export function sumFakeHeldLookups(
  options: Readonly<{
    submissions: readonly GeocodeSubmissionRecord[];
    excludeId?: string;
  }>,
): number {
  return options.submissions.reduce((sum, sub) => {
    const isHeld =
      sub.status === "reserved" ||
      sub.status === "dispatching" ||
      sub.status === "ambiguous";
    if (!isHeld || sub.submissionId === options.excludeId) {
      return sum;
    }
    return sum + sub.lookupCount;
  }, 0);
}

/** Sums accepted lookup counts for a job's submissions. */
export function sumFakeAcceptedLookups(
  submissions: readonly GeocodeSubmissionRecord[],
): number {
  return submissions.reduce((sum, sub) => {
    return sub.status === "accepted" ? sum + sub.lookupCount : sum;
  }, 0);
}

/** Checks whether any ref in `refs` already belongs to an accepted row. */
export function hasFakeAcceptedOverlap(
  options: Readonly<{
    submissions: readonly GeocodeSubmissionRecord[];
    refs: readonly number[];
  }>,
): boolean {
  const refSet = new Set(options.refs);
  return options.submissions.some((sub) => {
    return (
      sub.status === "accepted" &&
      sub.textRefs.some((ref) => {
        return refSet.has(ref);
      })
    );
  });
}

/** Checks whether all requested refs are uncovered and not accepted yet. */
export function areFakeRequestedRefsEligible(
  options: Readonly<{
    submissions: readonly GeocodeSubmissionRecord[];
    textRefs: readonly number[];
    uncoveredSet: ReadonlySet<number>;
  }>,
): boolean {
  const allUncovered = options.textRefs.every((ref) => {
    return options.uncoveredSet.has(ref);
  });
  return (
    allUncovered &&
    !hasFakeAcceptedOverlap({
      submissions: options.submissions,
      refs: options.textRefs,
    })
  );
}

/** Checks whether another submission is still `dispatching` or `ambiguous`. */
export function hasFakeUnresolvedDispatch(
  options: Readonly<{
    submissions: readonly GeocodeSubmissionRecord[];
    excludeId?: string;
  }>,
): boolean {
  return options.submissions.some((sub) => {
    return (
      sub.submissionId !== options.excludeId &&
      (sub.status === "dispatching" || sub.status === "ambiguous")
    );
  });
}

function _commitAcceptedRow(
  options: Readonly<SettleSubInput & { batchId: string }>,
): GeocodeSettlementOutcome {
  const { counters, sub, batchId } = options;
  sub.status = "accepted";
  sub.providerBatchId = batchId;
  counters.dailyUsed += sub.lookupCount;
  counters.monthlyUsed += sub.lookupCount;
  counters.usageCharges += sub.lookupCount;
  return {
    kind: "accepted",
    batchId,
    deadlineAt: sub.deadlineAt!,
    lookupCount: sumFakeAcceptedLookups(counters.submissions),
  };
}

function _settleAccepted(
  options: Readonly<SettleSubInput>,
): GeocodeSettlementOutcome {
  const { counters, sub, batchId } = options;
  if (batchId === undefined || batchId.trim().length === 0) {
    return { kind: "geocoding_reconciliation_required" };
  }
  const hasDuplicate = counters.submissions.some((other) => {
    return (
      other.submissionId !== sub.submissionId &&
      other.providerBatchId === batchId
    );
  });
  if (hasDuplicate) {
    return { kind: "geocoding_reconciliation_required" };
  }
  if (sub.status === "dispatching" || sub.status === "ambiguous") {
    return _commitAcceptedRow({ counters, sub, batchId });
  }
  if (sub.status === "accepted" && sub.providerBatchId === batchId) {
    return {
      kind: "accepted",
      batchId,
      deadlineAt: sub.deadlineAt!,
      lookupCount: sumFakeAcceptedLookups(counters.submissions),
    };
  }
  return { kind: "geocoding_reconciliation_required" };
}

function _settleRefused(
  options: Readonly<{ sub: GeocodeSubmissionRecord; batchId?: string }>,
): GeocodeSettlementOutcome {
  const { sub, batchId } = options;
  if (batchId !== undefined) {
    return { kind: "geocoding_reconciliation_required" };
  }
  if (sub.status === "dispatching" || sub.status === "ambiguous") {
    sub.status = "refused";
    return { kind: "refused" };
  }
  return sub.status === "refused"
    ? { kind: "refused" }
    : { kind: "geocoding_reconciliation_required" };
}

function _settleAmbiguous(
  options: Readonly<SettleSubInput>,
): GeocodeSettlementOutcome {
  const { counters, sub, batchId } = options;
  if (sub.status === "dispatching") {
    sub.status = "ambiguous";
    return { kind: "geocoding_reconciliation_required" };
  }
  if (sub.status !== "accepted") {
    return { kind: "geocoding_reconciliation_required" };
  }
  if (batchId !== undefined && batchId !== sub.providerBatchId) {
    return { kind: "geocoding_reconciliation_required" };
  }
  return {
    kind: "accepted",
    batchId: sub.providerBatchId!,
    deadlineAt: sub.deadlineAt!,
    lookupCount: sumFakeAcceptedLookups(counters.submissions),
  };
}

/** Applies SQL-equivalent settlement transitions on one fake ledger row. */
export function settleFakeLedgerRow(
  options: Readonly<{
    counters: FakeLedgerCounters;
    submissionId: string;
    verdict: GeocodeSettlementVerdict;
    batchId?: string;
  }>,
): GeocodeSettlementOutcome {
  const { counters, submissionId, verdict, batchId } = options;
  const sub = counters.submissions.find((entry) => {
    return entry.submissionId === submissionId;
  });
  if (sub === undefined) {
    return { kind: "geocoding_reconciliation_required" };
  }
  if (verdict === "accepted") {
    return _settleAccepted({ counters, sub, batchId });
  }
  if (verdict === "refused") {
    return _settleRefused({ sub, batchId });
  }
  return _settleAmbiguous({ counters, sub, batchId });
}

/** Applies fake `claimReadRetry` on `submissions` against `now`. */
export function claimFakeReadRetryRow(
  options: Readonly<{
    submissions: readonly GeocodeSubmissionRecord[];
    submissionId: string;
    now: () => number;
  }>,
): GeocodeStoreClaimReadRetryOutcome {
  const sub = options.submissions.find((entry) => {
    return entry.submissionId === options.submissionId;
  });
  const isRetryable =
    sub !== undefined &&
    sub.status === "accepted" &&
    !sub.retryUsed &&
    sub.deadlineAt !== undefined &&
    options.now() < Date.parse(sub.deadlineAt);
  if (!isRetryable) {
    return { kind: "exhausted" };
  }
  sub.retryUsed = true;
  return { kind: "retry" };
}

/** Applies fake `upsertProviderResults` preserving existing manual rows. */
export function upsertFakeProviderRows(
  options: Readonly<{
    addressesByKey: Map<string, FakeAddressRow>;
    addresses: readonly ResolvedGeocodeAddress[];
  }>,
): GeocodeStoreUpsertOutcome {
  let written = 0;
  options.addresses.forEach((address) => {
    const existing = options.addressesByKey.get(address.addressKey);
    if (existing?.source === "manual") {
      return;
    }
    options.addressesByKey.set(address.addressKey, {
      addressKey: address.addressKey,
      status: address.status,
      source: "provider",
      latitude: address.latitude,
      longitude: address.longitude,
      label: address.matchedLabel,
    });
    written += 1;
  });
  return { kind: "ok", written };
}
