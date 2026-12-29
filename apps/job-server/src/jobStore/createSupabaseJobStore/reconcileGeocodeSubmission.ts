import { GeocodeStoreResponseParsers } from "@job-server/jobStore/createSupabaseJobStore/GeocodeStoreResponseParsers";
import {
  DEFAULT_GEOCODE_RPC_TIMEOUT_MS,
  executeGeocodeStoreRpc,
} from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import type {
  GeocodeSettlementOutcome,
  GeocodeSettlementVerdict,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { JobStoreRpcClient } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";

type ReconcileGeocodeSubmissionOptions = {
  supabaseAdminClient: JobStoreRpcClient;
  submissionId: string;
  verdict: GeocodeSettlementVerdict;
  batchId?: string;
  rpcTimeoutMs?: number;
  signal?: AbortSignal;
};

/**
 * Reconciles a previously authorized geocoding submission receipt directly by
 * submission ID, independent of any live job, claim token, or handler context.
 *
 * Called by the dispatch receipt observer when a provider response arrives
 * outside ordinary claim-fenced processing.
 */
export async function reconcileGeocodeSubmission(
  options: Readonly<ReconcileGeocodeSubmissionOptions>,
): Promise<GeocodeSettlementOutcome> {
  const data = await executeGeocodeStoreRpc({
    operation: "Reconciling a geocoding submission",
    rpcTimeoutMs: options.rpcTimeoutMs ?? DEFAULT_GEOCODE_RPC_TIMEOUT_MS,
    callerSignal: options.signal,
    call: (effectiveSignal) => {
      return options.supabaseAdminClient
        .rpc("geocoding_submissions__reconcile", {
          p_submission_id: options.submissionId,
          p_verdict: options.verdict,
          // Generated database types emit `string` for nullable SQL `text`
          // params without a default, while PostgREST requires explicit `null`.
          p_batch_id: options.batchId ?? (null as never),
        })
        .abortSignal(effectiveSignal);
    },
  });
  return GeocodeStoreResponseParsers.parseSettlementOutcome(data);
}
