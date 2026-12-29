import { setTimeout as delay } from "node:timers/promises";
import { createGeoapifyBatchProvider } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { GeocodeDatasetJobParsers } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/GeocodeDatasetJobParsers";
import { runGeocodeDataset } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/runGeocodeDataset";
import { submitAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/submitAuthorizedBatch/submitAuthorizedBatch";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { reconcileGeocodeSubmission } from "@job-server/jobStore/createSupabaseJobStore/reconcileGeocodeSubmission";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type { SubmitAuthorizedBatchFn } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { RegisteredJobHandler } from "@job-server/jobHandlers/JobHandler.types";
import type { JobStoreRpcClient } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";
import type { JobServerEnv } from "@job-server/readJobServerEnv/readJobServerEnv";

function _buildProviderBindings(
  options: Readonly<{
    env: JobServerEnv;
    supabaseAdminClient: JobStoreRpcClient;
    fetchFn?: typeof fetch;
  }>,
): {
  provider: GeocodeBatchProvider | undefined;
  submitAuthorized: SubmitAuthorizedBatchFn | undefined;
} {
  const apiKey = options.env.geoapifyApiKey?.trim();
  if (apiKey === undefined || apiKey.length === 0) {
    return { provider: undefined, submitAuthorized: undefined };
  }
  const provider = createGeoapifyBatchProvider({
    apiKey,
    baseUrl: options.env.geoapifyBaseUrl,
    fetchFn: options.fetchFn,
  });
  return {
    provider,
    submitAuthorized: ({ submissionId, request }) => {
      return submitAuthorizedBatch({
        submissionId,
        request,
        provider,
        receiptSink: (receipt) => {
          return reconcileGeocodeSubmission({
            supabaseAdminClient: options.supabaseAdminClient,
            submissionId: receipt.submissionId,
            verdict: receipt.verdict,
            batchId: receipt.batchId,
          });
        },
      });
    },
  };
}

/**
 * Creates the registered `geocode_dataset` job handler for the job server.
 *
 * Binds the optional Geoapify batch provider, independent submission receipt
 * reconciliation sink, clock, and signal-aware wait once at startup while
 * reading each run's claim-scoped `geocodeStore` strictly from handler context.
 * Listed in `JOB_HANDLER_FACTORIES`.
 */
export function createGeocodeDatasetJobHandler(
  dependencies: Readonly<{
    env: JobServerEnv;
    supabaseAdminClient: JobStoreRpcClient;
    logger: JobServerLogger;
    fetchFn?: typeof fetch;
  }>,
): RegisteredJobHandler {
  const { provider, submitAuthorized } = _buildProviderBindings({
    env: dependencies.env,
    supabaseAdminClient: dependencies.supabaseAdminClient,
    fetchFn: dependencies.fetchFn,
  });
  return registerJobHandler({
    jobType: "geocode_dataset",
    parsePayload: GeocodeDatasetJobParsers.parsePayload,
    parseState: GeocodeDatasetJobParsers.parseState,
    run: (context) => {
      return runGeocodeDataset({
        context,
        dependencies: {
          provider,
          submitAuthorized,
          dailyLookupCeiling: dependencies.env.geocodingDailyLookupCeiling,
          sleep: ({ milliseconds, signal }) => {
            return delay(Math.max(0, milliseconds), undefined, { signal });
          },
          now: Date.now,
          logger: dependencies.logger,
        },
      });
    },
  });
}
