import { GeocodeStoreResponseParsers } from "@job-server/jobStore/createSupabaseJobStore/GeocodeStoreResponseParsers";
import {
  DEFAULT_GEOCODE_RPC_TIMEOUT_MS,
  executeGeocodeStoreRpc,
} from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import type { Json } from "$/types/database.types";
import type { ResolvedGeocodeAddress } from "$/utils/geocoding/geocodeResolution.types";
import type {
  GeocodeDatasetStore,
  GeocodeStoreAuthorizeOutcome,
  GeocodeStoreClaimReadRetryOutcome,
  GeocodeStoreInspectOutcome,
  GeocodeStoreReserveOutcome,
  GeocodeStoreSettleOutcome,
  GeocodeStoreUpsertOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { JobStoreRpcClient } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import type { JobStoreRpcResponse } from "@job-server/jobStore/createSupabaseJobStore/executeJobStoreRpc";
import type { BindGeocodeRunOptions } from "@job-server/jobStore/JobStore.types";

type CreateSupabaseGeocodeDatasetStoreOptions = BindGeocodeRunOptions & {
  supabaseAdminClient: JobStoreRpcClient;
  rpcTimeoutMs?: number;
};

type ScopedStoreContext = BindGeocodeRunOptions & {
  supabaseAdminClient: JobStoreRpcClient;
  rpcTimeoutMs: number;
};

type RunScopedRpcOptions<TOutcome extends { kind: string }> = {
  context: ScopedStoreContext;
  operation: string;
  allowLocationInvalid?: boolean;
  call: (effectiveSignal: AbortSignal) => PromiseLike<JobStoreRpcResponse>;
  parse: (raw: unknown) => TOutcome;
};

function _toProviderResultJson(
  address: Readonly<ResolvedGeocodeAddress>,
): Json {
  return {
    addressKey: address.addressKey,
    addressText: address.addressText,
    status: address.status,
    latitude: address.latitude ?? null,
    longitude: address.longitude ?? null,
    precision: address.precision ?? null,
    matchedLevel: address.matchedLevel ?? null,
    matchedLabel: address.matchedLabel ?? null,
    confidence: address.confidence ?? null,
  };
}

async function _runScopedRpc<TOutcome extends { kind: string }>(
  options: Readonly<RunScopedRpcOptions<TOutcome>>,
): Promise<TOutcome> {
  const data = await executeGeocodeStoreRpc({
    operation: options.operation,
    rpcTimeoutMs: options.context.rpcTimeoutMs,
    callerSignal: options.context.signal,
    allowLocationInvalid: options.allowLocationInvalid,
    call: options.call,
  });
  const outcome = options.parse(data);
  if (outcome.kind === "lost") {
    options.context.onLost();
  }
  return outcome;
}

function _inspect(
  context: ScopedStoreContext,
): Promise<GeocodeStoreInspectOutcome> {
  return _runScopedRpc({
    context,
    operation: "Inspecting geocoding job state",
    parse: GeocodeStoreResponseParsers.parseInspectOutcome,
    call: (effectiveSignal) => {
      return context.supabaseAdminClient
        .rpc("geocoding_submissions__inspect", {
          p_job_id: context.jobId,
          p_claim_id: context.claimId,
        })
        .abortSignal(effectiveSignal);
    },
  });
}

function _reserve(
  options: Readonly<{
    context: ScopedStoreContext;
    params: Parameters<GeocodeDatasetStore["reserve"]>[0];
  }>,
): Promise<GeocodeStoreReserveOutcome> {
  const { context, params } = options;
  return _runScopedRpc({
    context,
    operation: "Reserving a geocoding batch",
    parse: GeocodeStoreResponseParsers.parseReserveOutcome,
    call: (effectiveSignal) => {
      return context.supabaseAdminClient
        .rpc("geocoding_submissions__reserve", {
          p_job_id: context.jobId,
          p_claim_id: context.claimId,
          p_level: params.level,
          p_text_refs: [...params.textRefs],
          p_daily_ceiling: params.dailyCeiling,
        })
        .abortSignal(effectiveSignal);
    },
  });
}

function _authorize(
  options: Readonly<{
    context: ScopedStoreContext;
    params: Parameters<GeocodeDatasetStore["authorize"]>[0];
  }>,
): Promise<GeocodeStoreAuthorizeOutcome> {
  const { context, params } = options;
  return _runScopedRpc({
    context,
    operation: "Authorizing a geocoding batch",
    parse: GeocodeStoreResponseParsers.parseAuthorizeOutcome,
    call: (effectiveSignal) => {
      return context.supabaseAdminClient
        .rpc("geocoding_submissions__authorize", {
          p_job_id: context.jobId,
          p_claim_id: context.claimId,
          p_submission_id: params.submissionId,
          p_daily_ceiling: params.dailyCeiling,
        })
        .abortSignal(effectiveSignal);
    },
  });
}

function _settle(
  options: Readonly<{
    context: ScopedStoreContext;
    params: Parameters<GeocodeDatasetStore["settle"]>[0];
  }>,
): Promise<GeocodeStoreSettleOutcome> {
  const { context, params } = options;
  return _runScopedRpc({
    context,
    operation: "Settling a geocoding batch",
    parse: GeocodeStoreResponseParsers.parseSettleOutcome,
    call: (effectiveSignal) => {
      return context.supabaseAdminClient
        .rpc("geocoding_submissions__settle", {
          p_job_id: context.jobId,
          p_claim_id: context.claimId,
          p_submission_id: params.submissionId,
          p_verdict: params.verdict,
          // Generated database types emit `string` for nullable SQL `text`
          // params without a default, while PostgREST requires explicit `null`.
          p_batch_id: params.batchId ?? (null as never),
        })
        .abortSignal(effectiveSignal);
    },
  });
}

function _claimReadRetry(
  options: Readonly<{ context: ScopedStoreContext; submissionId: string }>,
): Promise<GeocodeStoreClaimReadRetryOutcome> {
  const { context, submissionId } = options;
  return _runScopedRpc({
    context,
    operation: "Claiming a geocoding batch read retry",
    parse: GeocodeStoreResponseParsers.parseClaimReadRetryOutcome,
    call: (effectiveSignal) => {
      return context.supabaseAdminClient
        .rpc("geocoding_submissions__claim_read_retry", {
          p_job_id: context.jobId,
          p_claim_id: context.claimId,
          p_submission_id: submissionId,
        })
        .abortSignal(effectiveSignal);
    },
  });
}

function _upsertProviderResults(
  options: Readonly<{
    context: ScopedStoreContext;
    addresses: readonly ResolvedGeocodeAddress[];
  }>,
): Promise<GeocodeStoreUpsertOutcome> {
  const { context, addresses } = options;
  return _runScopedRpc({
    context,
    operation: "Persisting geocoding provider results",
    allowLocationInvalid: true,
    parse: GeocodeStoreResponseParsers.parseUpsertOutcome,
    call: (effectiveSignal) => {
      return context.supabaseAdminClient
        .rpc("datasets__geocoded_addresses__upsert_provider_results", {
          p_job_id: context.jobId,
          p_claim_id: context.claimId,
          p_results: addresses.map(_toProviderResultJson),
        })
        .abortSignal(effectiveSignal);
    },
  });
}

/**
 * Creates a claim-scoped `GeocodeDatasetStore` bound to one running job's
 * `(jobId, claimId)` pair, abort signal, and ownership-loss callback.
 *
 * Called by `createSupabaseJobStore` when `runClaimedJob` prepares a
 * `geocode_dataset` execution so handlers cannot forge claim targets or access
 * raw RPC clients.
 */
export function createSupabaseGeocodeDatasetStore(
  options: Readonly<CreateSupabaseGeocodeDatasetStoreOptions>,
): GeocodeDatasetStore {
  const context: ScopedStoreContext = {
    supabaseAdminClient: options.supabaseAdminClient,
    rpcTimeoutMs: options.rpcTimeoutMs ?? DEFAULT_GEOCODE_RPC_TIMEOUT_MS,
    jobId: options.jobId,
    claimId: options.claimId,
    signal: options.signal,
    onLost: options.onLost,
  };
  return {
    inspect: () => {
      return _inspect(context);
    },
    reserve: (params) => {
      return _reserve({ context, params });
    },
    authorize: (params) => {
      return _authorize({ context, params });
    },
    settle: (params) => {
      return _settle({ context, params });
    },
    claimReadRetry: (submissionId) => {
      return _claimReadRetry({ context, submissionId });
    },
    upsertProviderResults: (addresses) => {
      return _upsertProviderResults({ context, addresses });
    },
  };
}
