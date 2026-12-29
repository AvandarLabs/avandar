import type {
  GeocodeLookupResult,
  ResolvedGeocodeAddress,
} from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type { JobHandlerContext } from "@job-server/jobHandlers/JobHandler.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";

/**
 * Snapshot of the saved location settings used to build a dataset's lookup
 * chains. Enqueue and live run fencing compare this snapshot against the
 * locked binding row so stale work fails closed.
 */
export type ExpectedBinding = {
  id: string;
  updatedAt: string;
  datasetId: string;
  workspaceId: string;
  addressColumnIds: string[];
  countryCode: string;
  language: string;
};

/**
 * Canonical private payload stored for a `geocode_dataset` background job.
 * Combines the expected binding snapshot with the ordered lookup chains
 * confirmed by the user.
 */
export type GeocodeDatasetPayload = ExpectedBinding & {
  chains: GeocodeChain[];
};

/**
 * Serializable metadata for one accepted provider batch tracked in a
 * `geocode_dataset` job checkpoint so polling can resume across restarts.
 */
export type GeocodeBatchRecord = {
  submissionId: string;
  batchId: string;
  texts: string[];
  deadlineAt: string;
  retryUsed: boolean;
};

/**
 * Recoverable checkpoint state stored for an in-flight `geocode_dataset` job.
 * Tracks the active fallback level, accepted batches still being polled, and
 * provider lookup results collected so far.
 */
export type GeocodeDatasetState = {
  level: number;
  batches: GeocodeBatchRecord[];
  resultsByText: Record<string, GeocodeLookupResult>;
};

/**
 * Terminal summary returned by a completed `geocode_dataset` job. Reports
 * persisted match and miss counts, accepted lookup volume, remaining
 * uncovered chains, and an optional quota stop reason.
 */
export type GeocodeDatasetResult = {
  foundCount: number;
  notFoundCount: number;
  lookupCount: number;
  remainingCount: number;
  stoppedReason?: "allowance_reached";
};

/**
 * Lifecycle state of one row in `public.geocoding_submissions`:
 * - `reserved`: capacity held before dispatch
 * - `dispatching`: authorized for a single provider POST
 * - `ambiguous`: post-dispatch outcome unconfirmed and blocking new runs
 * - `accepted`: provider receipt recorded and usage charged once
 * - `refused`: authoritative pre-acceptance refusal with zero charge
 * - `released`: undispatched reservation returned to quota
 */
export type GeocodeSubmissionStatus =
  | "reserved"
  | "dispatching"
  | "ambiguous"
  | "accepted"
  | "refused"
  | "released";

/**
 * Summary of one payload chain that already has a persisted row in
 * `public.datasets__geocoded_addresses`, identified by zero-based chain index.
 */
export type GeocodeCoveredChain = {
  chainIndex: number;
  status: "found" | "not_found";
  source: "provider" | "manual";
};

/**
 * Service-side metadata for one submission ledger row belonging to the bound
 * `geocode_dataset` job, returned by `GeocodeDatasetStore.inspect`.
 */
export type GeocodeSubmissionRecord = {
  submissionId: string;
  sequenceNo: number;
  level: number;
  textRefs: number[];
  lookupCount: number;
  firstCount: number;
  status: GeocodeSubmissionStatus;
  providerBatchId: string | undefined;
  deadlineAt: string | undefined;
  retryUsed: boolean;
};

/**
 * Outcome of inspecting a claim-fenced `geocode_dataset` run:
 * - `ok`: live run with covered chains, ordered submissions, and job lookup sum
 * - `lost`: job ownership or claim token is no longer valid
 * - `stale`: dataset location settings changed since enqueue, with verified
 *   counts for the live owner
 */
export type GeocodeStoreInspectOutcome =
  | {
      kind: "ok";
      covered: GeocodeCoveredChain[];
      submissions: GeocodeSubmissionRecord[];
      lookupCount: number;
    }
  | { kind: "lost" }
  | {
      kind: "stale";
      foundCount: number;
      notFoundCount: number;
      lookupCount: number;
    };

/**
 * Outcome of reserving lookup capacity for a batch of text references:
 * - `reserved`: hold created or reused with selected dictionary ordinals
 * - `refresh`: coverage or existing reservation changed and caller must inspect
 * - `allowance_reached`: workspace monthly allowance cannot admit first lookups
 * - `daily_capacity_reached`: global UTC-day ceiling has no remaining room
 * - `geocoding_reconciliation_required`: unresolved dispatch blocks new work
 * - `lost`: job ownership or claim token is no longer valid
 * - `stale`: dataset location settings changed since enqueue
 */
export type GeocodeStoreReserveOutcome =
  | { kind: "reserved"; submissionId: string; textRefs: number[] }
  | { kind: "refresh" }
  | { kind: "allowance_reached" }
  | { kind: "daily_capacity_reached" }
  | { kind: "geocoding_reconciliation_required" }
  | { kind: "lost" }
  | { kind: "stale" };

/**
 * Outcome of authorizing a reserved submission for a single provider POST:
 * - `dispatch`: transitioned to `dispatching` and caller may send one POST
 * - `refresh`: reservation was released after revalidation and caller replans
 * - `geocoding_reconciliation_required`: unresolved dispatch blocks sending
 * - `lost`: job ownership or claim token is no longer valid
 * - `stale`: dataset location settings changed since enqueue
 */
export type GeocodeStoreAuthorizeOutcome =
  | { kind: "dispatch"; submissionId: string; textRefs: number[] }
  | { kind: "refresh" }
  | { kind: "geocoding_reconciliation_required" }
  | { kind: "lost" }
  | { kind: "stale" };

/**
 * Settlement verdict passed when finalizing an authorized batch submission:
 * - `accepted`: provider returned a verified batch identifier
 * - `refused`: authoritative proof that the provider did not accept the batch
 * - `ambiguous`: post-dispatch outcome could not be confirmed
 */
export type GeocodeSettlementVerdict = "accepted" | "refused" | "ambiguous";

/**
 * Settlement result shared by live claim-fenced settlement and independent
 * receipt reconciliation:
 * - `accepted`: receipt recorded with batch ID, deadline, and job lookup sum
 * - `refused`: submission closed with zero charge
 * - `geocoding_reconciliation_required`: submission remains unresolved
 */
export type GeocodeSettlementOutcome =
  | {
      kind: "accepted";
      batchId: string;
      deadlineAt: string;
      lookupCount: number;
    }
  | { kind: "refused" }
  | { kind: "geocoding_reconciliation_required" };

/**
 * Outcome of settling a submission under a claim-fenced run, extending
 * `GeocodeSettlementOutcome` with ownership loss and stale settings signals.
 */
export type GeocodeStoreSettleOutcome =
  | GeocodeSettlementOutcome
  | { kind: "lost" }
  | { kind: "stale" };

/**
 * Outcome of claiming the single allowed read retry for an accepted batch:
 * - `retry`: retry token claimed before the original deadline
 * - `exhausted`: retry already consumed, deadline passed, or batch ineligible
 * - `lost`: job ownership or claim token is no longer valid
 * - `stale`: dataset location settings changed since enqueue
 */
export type GeocodeStoreClaimReadRetryOutcome =
  | { kind: "retry" }
  | { kind: "exhausted" }
  | { kind: "lost" }
  | { kind: "stale" };

/**
 * Outcome of upserting one chunk of provider geocoding results:
 * - `ok`: chunk validated and applied with count of rows inserted or updated
 * - `lost`: job ownership or claim token is no longer valid
 * - `stale`: dataset location settings changed since enqueue
 */
export type GeocodeStoreUpsertOutcome =
  | { kind: "ok"; written: number }
  | { kind: "lost" }
  | { kind: "stale" };

/**
 * Claim-scoped persistence capability bound to one running `geocode_dataset`
 * job. Provided to the job handler so every reservation, dispatch transition,
 * retry claim, and result write runs under the job's active fencing claim.
 */
export type GeocodeDatasetStore = {
  /** Inspects covered chains, submission ledger rows, and job lookup total. */
  inspect: () => Promise<GeocodeStoreInspectOutcome>;
  /** Reserves capacity for one batch of text references at `level`. */
  reserve: (
    options: Readonly<{
      level: number;
      textRefs: readonly number[];
      dailyCeiling: number;
    }>,
  ) => Promise<GeocodeStoreReserveOutcome>;
  /** Authorizes a reserved submission for a single provider POST. */
  authorize: (
    options: Readonly<{
      submissionId: string;
      dailyCeiling: number;
    }>,
  ) => Promise<GeocodeStoreAuthorizeOutcome>;
  /** Records the settlement verdict for an authorized submission. */
  settle: (
    options: Readonly<{
      submissionId: string;
      verdict: GeocodeSettlementVerdict;
      batchId?: string;
    }>,
  ) => Promise<GeocodeStoreSettleOutcome>;
  /** Claims the single allowed known-ID read retry before deadline. */
  claimReadRetry: (
    submissionId: string,
  ) => Promise<GeocodeStoreClaimReadRetryOutcome>;
  /** Upserts a validated chunk of provider results without touching manuals. */
  upsertProviderResults: (
    addresses: readonly ResolvedGeocodeAddress[],
  ) => Promise<GeocodeStoreUpsertOutcome>;
};

/**
 * Input passed to a batch geocoding provider submission call. Shared by
 * `submitAuthorizedBatch` and dataset geocoding run dependencies.
 */
export type GeocodeBatchSubmitRequest = Parameters<
  GeocodeBatchProvider["submitBatch"]
>[0];

/**
 * Narrow service-side receipt sink bound outside the job handler to reconcile
 * an already-authorized submission's verified acceptance or certified refusal
 * when ownership or the live handler context is lost while dispatch is in
 * flight.
 */
export type GeocodeReceiptSink = (
  options: Readonly<{
    submissionId: string;
    verdict: "accepted" | "refused";
    batchId?: string;
  }>,
) => Promise<GeocodeSettlementOutcome>;

/**
 * Result returned by `submitAuthorizedBatch` on a live provider response,
 * pairing the returned batch token with an optional promise that settles with
 * the reconciled job lookup total when the independent receipt sink confirms
 * acceptance for that batch.
 */
export type AuthorizedBatchSubmitResult = {
  batchId: string;
  confirmedLookupCount?: Promise<number | undefined>;
};

/**
 * Bound authorized-dispatch entrypoint passed to `runGeocodeDataset` so every
 * provider POST is observed by the independent receipt sink before fetch.
 */
export type SubmitAuthorizedBatchFn = (
  options: Readonly<{
    submissionId: string;
    request: GeocodeBatchSubmitRequest;
  }>,
) => Promise<AuthorizedBatchSubmitResult>;

/**
 * External collaborators injected into `runGeocodeDataset` by the job handler
 * factory or test harnesses: optional provider adapter, bound authorized
 * submitter, global UTC-day ceiling, signal-aware sleep, clock, and logger.
 */
export type GeocodeDatasetDependencies = {
  provider: GeocodeBatchProvider | undefined;
  submitAuthorized?: SubmitAuthorizedBatchFn;
  dailyLookupCeiling: number;
  sleep: (
    options: Readonly<{ milliseconds: number; signal: AbortSignal }>,
  ) => Promise<void>;
  now: () => number;
  logger: JobServerLogger;
};

/**
 * Immutable bidirectional text dictionary derived once from a job payload's
 * chains in `(chainIndex, levelPosition)` order, matching the SQL submission
 * ledger's `min(flat_ordinal)` text references.
 */
export type GeocodeTextDictionary = {
  refByText: Map<string, number>;
  textByRef: Map<number, string>;
  levelsByRef: Map<number, Set<number>>;
};

/**
 * Outcome returned by `runGeocodeLevel` after executing one fallback level:
 * - `completed`: no remaining eligible work at this level
 * - `allowanceReached`: monthly workspace room blocked remaining first lookups
 * - `dailyCapacityReached`: global UTC-day capacity reached
 * - `providerUnavailable`: provider missing, refused, or read exhausted
 * - `reconciliationRequired`: unresolved dispatch or ledger mismatch
 * - `stale`: dataset location settings changed while owned
 * - `cancelled`: shutdown, ownership loss, or false progress stopped the run
 */
export type GeocodeLevelOutcome =
  | "completed"
  | "allowanceReached"
  | "dailyCapacityReached"
  | "providerUnavailable"
  | "reconciliationRequired"
  | "stale"
  | "cancelled";

/**
 * Mutable in-memory execution state shared between `runGeocodeDataset` and
 * `runGeocodeLevel` for one claim-fenced `geocode_dataset` run.
 */
export type GeocodeDatasetRun = {
  context: JobHandlerContext<GeocodeDatasetPayload, GeocodeDatasetState>;
  store: GeocodeDatasetStore;
  dependencies: GeocodeDatasetDependencies;
  dictionary: GeocodeTextDictionary;
  resultsByText: Map<string, GeocodeLookupResult>;
  coveredByChainIndex: Map<number, GeocodeCoveredChain>;
  submissions: GeocodeSubmissionRecord[];
  activeBatches: GeocodeBatchRecord[];
  lookupCount: number;
  level: number;
  didHitAllowance: boolean;
  pendingReceiptLookupCount?: Promise<number | undefined>;
};
