/**
 * In-memory compare-and-set fake `GeocodeDatasetStore` and independent receipt
 * sink used by `runGeocodeDataset` and lifecycle integration tests.
 */
import {
  claimFakeReadRetryRow,
  makeFakeDictionaryFromChains,
  settleFakeLedgerRow,
  upsertFakeProviderRows,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.storeHelpers.fixtures";
import {
  authorizeFakeClaim,
  checkFakeClaimScope,
  inspectFakeClaim,
  reserveFakeClaim,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.storeOps.fixtures";
import type {
  GeocodeLookupResult,
  ResolvedGeocodeAddress,
} from "$/utils/geocoding/geocodeResolution.types";
import type {
  GeocodeDatasetPayload,
  GeocodeDatasetState,
  GeocodeDatasetStore,
  GeocodeReceiptSink,
  GeocodeStoreAuthorizeOutcome,
  GeocodeStoreClaimReadRetryOutcome,
  GeocodeStoreInspectOutcome,
  GeocodeStoreReserveOutcome,
  GeocodeStoreSettleOutcome,
  GeocodeStoreUpsertOutcome,
  GeocodeSubmissionRecord,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { FakeAddressRow } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.storeHelpers.fixtures";
import type { FakeBoundClaimContext } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.storeOps.fixtures";

export type { FakeAddressRow } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.storeHelpers.fixtures";

/** Optional hooks invoked before each in-memory store method runs. */
export type FakeGeocodeStoreHooks = {
  onInspect?: () => Promise<GeocodeStoreInspectOutcome | undefined> | void;
  onReserve?: (
    params: Parameters<GeocodeDatasetStore["reserve"]>[0],
  ) => Promise<GeocodeStoreReserveOutcome | undefined> | void;
  onAuthorize?: (
    params: Parameters<GeocodeDatasetStore["authorize"]>[0],
  ) => Promise<GeocodeStoreAuthorizeOutcome | undefined> | void;
  onSettle?: (
    params: Parameters<GeocodeDatasetStore["settle"]>[0],
  ) => Promise<GeocodeStoreSettleOutcome | undefined> | void;
  onClaimReadRetry?: (
    submissionId: string,
  ) => Promise<GeocodeStoreClaimReadRetryOutcome | undefined> | void;
  onUpsert?: (
    addresses: readonly ResolvedGeocodeAddress[],
  ) => Promise<GeocodeStoreUpsertOutcome | undefined> | void;
};

type FakeStoreOptions = {
  payload: GeocodeDatasetPayload;
  now: () => number;
  monthlyAllowance?: number;
  initialMonthlyUsed?: number;
  initialDailyUsed?: number;
  initialAddresses?: readonly FakeAddressRow[];
  initialSubmissions?: readonly GeocodeSubmissionRecord[];
  initialResultsByText?: Readonly<Record<string, GeocodeLookupResult>>;
  activeClaimId?: string;
  hooks?: FakeGeocodeStoreHooks;
};

type ManualLocationInput = Omit<FakeAddressRow, "source">;

/** Controllable in-memory ledger and dataset location store for tests. */
export type FakeGeocodeLedger = {
  addressesByKey: Map<string, FakeAddressRow>;
  savedResultsByText: Map<string, GeocodeLookupResult>;
  submissions: GeocodeSubmissionRecord[];
  events: string[];
  reconcileEvents: Array<{
    submissionId: string;
    verdict: "accepted" | "refused";
    batchId?: string;
  }>;
  upsertChunkSizes: number[];
  activeClaimId: string;
  isStale: boolean;
  isPayloadDeleted: boolean;
  monthlyAllowance: number;
  monthlyUsed: number;
  dailyUsed: number;
  usageCharges: number;
  hooks: FakeGeocodeStoreHooks;
  setManualLocation: (options: Readonly<ManualLocationInput>) => void;
  recordSavedState: (state: Readonly<GeocodeDatasetState>) => void;
  bindClaim: (
    options: Readonly<{ claimId: string; onLost?: () => void }>,
  ) => GeocodeDatasetStore;
  reconcile: GeocodeReceiptSink;
};

async function _runHookOrDefault<TOutcome extends { kind: string }>(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    hookResult: Promise<TOutcome | undefined> | TOutcome | undefined | void;
    fallback: () => TOutcome;
  }>,
): Promise<TOutcome> {
  const overridden = await options.hookResult;
  if (overridden !== undefined) {
    if (overridden.kind === "lost") {
      options.ctx.onLost?.();
    }
    return overridden;
  }
  return options.fallback();
}

function _bindReadAndPlanMethods(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    ledger: FakeGeocodeLedger;
  }>,
): Pick<GeocodeDatasetStore, "inspect" | "reserve" | "authorize"> {
  const { ctx, ledger } = options;
  return {
    inspect: () => {
      ledger.events.push(`inspect:${ctx.claimId}`);
      return _runHookOrDefault({
        ctx,
        hookResult: ledger.hooks.onInspect?.(),
        fallback: () => {
          return inspectFakeClaim(ctx);
        },
      });
    },
    reserve: (params) => {
      ledger.events.push(`reserve:${params.level}:${ctx.claimId}`);
      return _runHookOrDefault({
        ctx,
        hookResult: ledger.hooks.onReserve?.(params),
        fallback: () => {
          return reserveFakeClaim({ ctx, params });
        },
      });
    },
    authorize: (params) => {
      ledger.events.push(`authorize:${params.submissionId}:${ctx.claimId}`);
      return _runHookOrDefault({
        ctx,
        hookResult: ledger.hooks.onAuthorize?.(params),
        fallback: () => {
          return authorizeFakeClaim({ ctx, params });
        },
      });
    },
  };
}

function _bindSettleMethod(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    ledger: FakeGeocodeLedger;
  }>,
): GeocodeDatasetStore["settle"] {
  const { ctx, ledger } = options;
  return (params) => {
    ledger.events.push(`settle:${params.verdict}:${ctx.claimId}`);
    return _runHookOrDefault<GeocodeStoreSettleOutcome>({
      ctx,
      hookResult: ledger.hooks.onSettle?.(params),
      fallback: () => {
        return (
          checkFakeClaimScope(ctx) ??
          settleFakeLedgerRow({
            counters: ledger,
            submissionId: params.submissionId,
            verdict: params.verdict,
            batchId: params.batchId,
          })
        );
      },
    });
  };
}

function _bindClaimReadRetryMethod(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    ledger: FakeGeocodeLedger;
  }>,
): GeocodeDatasetStore["claimReadRetry"] {
  const { ctx, ledger } = options;
  return (submissionId) => {
    ledger.events.push(`claimReadRetry:${submissionId}:${ctx.claimId}`);
    return _runHookOrDefault({
      ctx,
      hookResult: ledger.hooks.onClaimReadRetry?.(submissionId),
      fallback: () => {
        return (
          checkFakeClaimScope(ctx) ??
          claimFakeReadRetryRow({
            submissions: ctx.ledger.submissions,
            submissionId,
            now: ctx.now,
          })
        );
      },
    });
  };
}

function _bindUpsertMethod(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    ledger: FakeGeocodeLedger;
  }>,
): GeocodeDatasetStore["upsertProviderResults"] {
  const { ctx, ledger } = options;
  return (addresses) => {
    ledger.events.push(`upsert:${addresses.length}:${ctx.claimId}`);
    ledger.upsertChunkSizes.push(addresses.length);
    return _runHookOrDefault({
      ctx,
      hookResult: ledger.hooks.onUpsert?.(addresses),
      fallback: () => {
        return (
          checkFakeClaimScope(ctx) ??
          upsertFakeProviderRows({
            addressesByKey: ctx.ledger.addressesByKey,
            addresses,
          })
        );
      },
    });
  };
}

function _bindClaimStore(
  options: Readonly<{
    ctx: FakeBoundClaimContext;
    ledger: FakeGeocodeLedger;
  }>,
): GeocodeDatasetStore {
  return {
    ..._bindReadAndPlanMethods(options),
    settle: _bindSettleMethod(options),
    claimReadRetry: _bindClaimReadRetryMethod(options),
    upsertProviderResults: _bindUpsertMethod(options),
  };
}

function _makeBaseLedgerState(
  options: Readonly<FakeStoreOptions>,
): Omit<
  FakeGeocodeLedger,
  "setManualLocation" | "recordSavedState" | "reconcile" | "bindClaim"
> {
  return {
    addressesByKey: new Map<string, FakeAddressRow>(
      (options.initialAddresses ?? []).map((row) => {
        return [row.addressKey, { ...row }];
      }),
    ),
    savedResultsByText: new Map<string, GeocodeLookupResult>(
      Object.entries(structuredClone(options.initialResultsByText ?? {})),
    ),
    submissions: (options.initialSubmissions ?? []).map((sub) => {
      return { ...sub, textRefs: [...sub.textRefs] };
    }),
    events: [],
    reconcileEvents: [],
    upsertChunkSizes: [],
    activeClaimId:
      options.activeClaimId ?? "55555555-5555-4555-8555-555555555555",
    isStale: false,
    isPayloadDeleted: false,
    monthlyAllowance: options.monthlyAllowance ?? 25_000,
    monthlyUsed: options.initialMonthlyUsed ?? 0,
    dailyUsed: options.initialDailyUsed ?? 0,
    usageCharges: 0,
    hooks: { ...options.hooks },
  };
}

/**
 * Creates an in-memory compare-and-set geocoding ledger and dataset address
 * store that enforces claim fencing, manual precedence, and quota holds.
 */
export function createFakeGeocodeLedger(
  options: Readonly<FakeStoreOptions>,
): FakeGeocodeLedger {
  const dict = makeFakeDictionaryFromChains(options.payload.chains);
  const ledger: FakeGeocodeLedger = {
    ..._makeBaseLedgerState(options),
    setManualLocation: (manual) => {
      ledger.addressesByKey.set(manual.addressKey, {
        ...manual,
        source: "manual",
      });
    },
    recordSavedState: (state) => {
      ledger.savedResultsByText = new Map<string, GeocodeLookupResult>(
        Object.entries(structuredClone(state.resultsByText)),
      );
    },
    reconcile: async ({ submissionId, verdict, batchId }) => {
      ledger.reconcileEvents.push({ submissionId, verdict, batchId });
      return settleFakeLedgerRow({
        counters: ledger,
        submissionId,
        verdict,
        batchId,
      });
    },
    bindClaim: ({ claimId, onLost }) => {
      return _bindClaimStore({
        ledger,
        ctx: {
          ledger,
          payload: options.payload,
          dict,
          now: options.now,
          claimId,
          onLost,
        },
      });
    },
  };
  return ledger;
}
