/**
 * Claim-fenced inspect, reserve, and authorize transitions backing the
 * in-memory compare-and-set fake `GeocodeDatasetStore`.
 */
import {
  areFakeRequestedRefsEligible,
  hasFakeAcceptedOverlap,
  hasFakeUnresolvedDispatch,
  makeFakeRefCoverage,
  sumFakeAcceptedLookups,
  sumFakeHeldLookups,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.storeHelpers.fixtures";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type {
  GeocodeCoveredChain,
  GeocodeDatasetPayload,
  GeocodeDatasetStore,
  GeocodeStoreAuthorizeOutcome,
  GeocodeStoreInspectOutcome,
  GeocodeStoreReserveOutcome,
  GeocodeSubmissionRecord,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type {
  FakeAddressRow,
  FakeDictEntry,
  FakeLedgerCounters,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.storeHelpers.fixtures";

const THIRTY_MINUTES_MS = 30 * 60_000;
const MAX_BATCH_SIZE = 1_000;

type FakeLedgerStateFields = {
  addressesByKey: Map<string, FakeAddressRow>;
  savedResultsByText: Map<string, GeocodeLookupResult>;
  activeClaimId: string;
  isStale: boolean;
  isPayloadDeleted: boolean;
  monthlyAllowance: number;
};

type FakeLedgerRuntimeSlice = FakeLedgerCounters & FakeLedgerStateFields;

/** Shared state slice required by fake store operation transitions. */
export type FakeBoundClaimContext = {
  ledger: FakeLedgerRuntimeSlice;
  payload: GeocodeDatasetPayload;
  dict: FakeDictEntry;
  now: () => number;
  claimId: string;
  onLost?: () => void;
};

type ReuseReservedRowOptions = {
  ctx: FakeBoundClaimContext;
  existing: GeocodeSubmissionRecord;
  params: Parameters<GeocodeDatasetStore["reserve"]>[0];
  uncoveredSet: ReadonlySet<number>;
  firstRefs: ReadonlySet<number>;
};

/** Checks claim ownership, payload presence, and stale binding status. */
export function checkFakeClaimScope(
  ctx: Readonly<FakeBoundClaimContext>,
): { kind: "lost" | "stale" } | undefined {
  if (ctx.ledger.isPayloadDeleted || ctx.ledger.activeClaimId !== ctx.claimId) {
    ctx.onLost?.();
    return { kind: "lost" };
  }
  return ctx.ledger.isStale ? { kind: "stale" } : undefined;
}

/** Runs fake claim-fenced `inspect`. */
export function inspectFakeClaim(
  ctx: Readonly<FakeBoundClaimContext>,
): GeocodeStoreInspectOutcome {
  if (ctx.ledger.isPayloadDeleted || ctx.ledger.activeClaimId !== ctx.claimId) {
    ctx.onLost?.();
    return { kind: "lost" };
  }
  const covered: GeocodeCoveredChain[] = [];
  ctx.payload.chains.forEach((chain, chainIndex) => {
    const row = ctx.ledger.addressesByKey.get(chain.addressKey);
    if (row !== undefined) {
      covered.push({ chainIndex, status: row.status, source: row.source });
    }
  });
  const lookupCount = sumFakeAcceptedLookups(ctx.ledger.submissions);
  if (ctx.ledger.isStale) {
    const foundCount = covered.filter((entry) => {
      return entry.status === "found";
    }).length;
    return {
      kind: "stale",
      foundCount,
      notFoundCount: covered.length - foundCount,
      lookupCount,
    };
  }
  return {
    kind: "ok",
    covered,
    submissions: ctx.ledger.submissions.map((sub) => {
      return { ...sub, textRefs: [...sub.textRefs] };
    }),
    lookupCount,
  };
}

function _reuseReservedRow(
  options: Readonly<ReuseReservedRowOptions>,
): GeocodeStoreReserveOutcome {
  const { ctx, existing, params, uncoveredSet, firstRefs } = options;
  const requestedSet = new Set(params.textRefs);
  const firstCount = existing.textRefs.filter((ref) => {
    return firstRefs.has(ref);
  }).length;
  const isValidReuse =
    existing.level === params.level &&
    existing.textRefs.every((ref) => {
      return uncoveredSet.has(ref) && requestedSet.has(ref);
    }) &&
    !hasFakeAcceptedOverlap({
      submissions: ctx.ledger.submissions,
      refs: existing.textRefs,
    }) &&
    firstCount === existing.firstCount;
  return isValidReuse
    ? {
        kind: "reserved",
        submissionId: existing.submissionId,
        textRefs: [...existing.textRefs],
      }
    : { kind: "refresh" };
}

function _computeQuotaSelection(
  options: Readonly<{
    ledger: FakeBoundClaimContext["ledger"];
    params: Parameters<GeocodeDatasetStore["reserve"]>[0];
    firstRefs: ReadonlySet<number>;
  }>,
): { selected: number[]; firstCount: number; dailyRoom: number } {
  const { ledger, params, firstRefs } = options;
  const held = sumFakeHeldLookups({ submissions: ledger.submissions });
  const dailyRoom = Math.max(0, params.dailyCeiling - ledger.dailyUsed - held);
  const monthlyRoom = Math.max(
    0,
    ledger.monthlyAllowance - ledger.monthlyUsed - held,
  );
  const firstCandidates = params.textRefs.filter((ref) => {
    return firstRefs.has(ref);
  });
  const fallbackCandidates = params.textRefs.filter((ref) => {
    return !firstRefs.has(ref);
  });
  const totalCap = Math.min(MAX_BATCH_SIZE, dailyRoom);
  const selectedFirst = firstCandidates.slice(
    0,
    Math.min(totalCap, monthlyRoom),
  );
  const selectedFallback = fallbackCandidates.slice(
    0,
    Math.max(0, totalCap - selectedFirst.length),
  );
  return {
    selected: [...selectedFirst, ...selectedFallback],
    firstCount: selectedFirst.length,
    dailyRoom,
  };
}

function _selectRefsToReserve(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    params: Parameters<GeocodeDatasetStore["reserve"]>[0];
    firstRefs: ReadonlySet<number>;
  }>,
): GeocodeStoreReserveOutcome {
  const { ledger } = options.ctx;
  const { selected, firstCount, dailyRoom } = _computeQuotaSelection({
    ledger,
    params: options.params,
    firstRefs: options.firstRefs,
  });
  if (selected.length === 0) {
    return dailyRoom <= 0
      ? { kind: "daily_capacity_reached" }
      : { kind: "allowance_reached" };
  }
  const seq = ledger.submissions.length;
  const suffix = String(seq + 1).padStart(12, "0");
  const submissionId = `aaaaaaaa-aaaa-4aaa-8aaa-${suffix}`;
  ledger.submissions.push({
    submissionId,
    sequenceNo: seq,
    level: options.params.level,
    textRefs: selected,
    lookupCount: selected.length,
    firstCount,
    status: "reserved",
    providerBatchId: undefined,
    deadlineAt: undefined,
    retryUsed: false,
  });
  return { kind: "reserved", submissionId, textRefs: [...selected] };
}

function _reserveAfterScopeAndCoverage(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    params: Parameters<GeocodeDatasetStore["reserve"]>[0];
  }>,
): GeocodeStoreReserveOutcome {
  const { ctx, params } = options;
  const { uncoveredByLevel, firstRefs } = makeFakeRefCoverage({
    chains: ctx.payload.chains,
    addressesByKey: ctx.ledger.addressesByKey,
    submissions: ctx.ledger.submissions,
    savedResultsByText: ctx.ledger.savedResultsByText,
    dict: ctx.dict,
  });
  const uncoveredSet = uncoveredByLevel.get(params.level) ?? new Set<number>();
  const existing = ctx.ledger.submissions.find((sub) => {
    return sub.status === "reserved";
  });
  if (existing !== undefined) {
    return _reuseReservedRow({
      ctx,
      existing,
      params,
      uncoveredSet,
      firstRefs,
    });
  }
  const eligible = areFakeRequestedRefsEligible({
    submissions: ctx.ledger.submissions,
    textRefs: params.textRefs,
    uncoveredSet,
  });
  return eligible
    ? _selectRefsToReserve({ ctx, params, firstRefs })
    : { kind: "refresh" };
}

/** Runs fake claim-fenced `reserve`. */
export function reserveFakeClaim(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    params: Parameters<GeocodeDatasetStore["reserve"]>[0];
  }>,
): GeocodeStoreReserveOutcome {
  const scope = checkFakeClaimScope(options.ctx);
  if (scope !== undefined) {
    return scope;
  }
  if (
    hasFakeUnresolvedDispatch({ submissions: options.ctx.ledger.submissions })
  ) {
    return { kind: "geocoding_reconciliation_required" };
  }
  return _reserveAfterScopeAndCoverage(options);
}

function _isReservedSubmissionStillValid(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    sub: GeocodeSubmissionRecord;
    dailyCeiling: number;
  }>,
): boolean {
  const { ctx, sub, dailyCeiling } = options;
  const { uncoveredByLevel, firstRefs } = makeFakeRefCoverage({
    chains: ctx.payload.chains,
    addressesByKey: ctx.ledger.addressesByKey,
    submissions: ctx.ledger.submissions,
    savedResultsByText: ctx.ledger.savedResultsByText,
    dict: ctx.dict,
  });
  const uncoveredSet = uncoveredByLevel.get(sub.level) ?? new Set<number>();
  const heldOther = sumFakeHeldLookups({
    submissions: ctx.ledger.submissions,
    excludeId: sub.submissionId,
  });
  const dailyRoom = Math.max(
    0,
    dailyCeiling - ctx.ledger.dailyUsed - heldOther,
  );
  const monthlyRoom = Math.max(
    0,
    ctx.ledger.monthlyAllowance - ctx.ledger.monthlyUsed - heldOther,
  );
  const recomputedFirst = sub.textRefs.filter((ref) => {
    return firstRefs.has(ref);
  }).length;
  return (
    areFakeRequestedRefsEligible({
      submissions: ctx.ledger.submissions,
      textRefs: sub.textRefs,
      uncoveredSet,
    }) &&
    recomputedFirst === sub.firstCount &&
    sub.lookupCount <= dailyRoom &&
    sub.firstCount <= monthlyRoom
  );
}

function _validateSubmissionForAuthorize(
  options: Readonly<{ ctx: FakeBoundClaimContext; submissionId: string }>,
):
  | { ready: true; sub: GeocodeSubmissionRecord }
  | { ready: false; outcome: GeocodeStoreAuthorizeOutcome } {
  const { submissions } = options.ctx.ledger;
  const sub = submissions.find((entry) => {
    return entry.submissionId === options.submissionId;
  });
  const isActiveStatus =
    sub?.status === "reserved" ||
    sub?.status === "dispatching" ||
    sub?.status === "ambiguous";
  if (sub === undefined || !isActiveStatus) {
    return { ready: false, outcome: { kind: "refresh" } };
  }
  if (
    sub.status !== "reserved" ||
    hasFakeUnresolvedDispatch({ submissions, excludeId: sub.submissionId })
  ) {
    return {
      ready: false,
      outcome: { kind: "geocoding_reconciliation_required" },
    };
  }
  return { ready: true, sub };
}

/** Runs fake claim-fenced `authorize`. */
export function authorizeFakeClaim(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    params: Parameters<GeocodeDatasetStore["authorize"]>[0];
  }>,
): GeocodeStoreAuthorizeOutcome {
  const { ctx, params } = options;
  const scope = checkFakeClaimScope(ctx);
  if (scope !== undefined) {
    return scope;
  }
  const checked = _validateSubmissionForAuthorize({
    ctx,
    submissionId: params.submissionId,
  });
  if (!checked.ready) {
    return checked.outcome;
  }
  if (
    !_isReservedSubmissionStillValid({
      ctx,
      sub: checked.sub,
      dailyCeiling: params.dailyCeiling,
    })
  ) {
    checked.sub.status = "released";
    return { kind: "refresh" };
  }
  checked.sub.status = "dispatching";
  const deadline = new Date(ctx.now() + THIRTY_MINUTES_MS).toISOString();
  checked.sub.deadlineAt = deadline;
  return {
    kind: "dispatch",
    submissionId: checked.sub.submissionId,
    textRefs: [...checked.sub.textRefs],
  };
}
