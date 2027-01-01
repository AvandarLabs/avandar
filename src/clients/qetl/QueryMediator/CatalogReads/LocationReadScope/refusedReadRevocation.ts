import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { runWithAuthorizingLocationQuery } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryScopeRecords";
import {
  advanceSessionGeneration,
  getDatasetEpoch,
  revokeDatasetScope,
  scopeState,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { isOutdatedRefusal } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/outdatedRefusals";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RefusableReadOptions } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";

type RefusableAttemptOptions<Data> = Required<
  Pick<RefusableReadOptions<Data>, "datasetIds" | "isScopeCurrent" | "read">
> &
  Pick<RefusableReadOptions<Data>, "getQuery"> &
  Readonly<{ canAskAgain: boolean }>;

/**
 * Captures the session and dataset epochs a read starts under and returns a
 * check of whether they still hold. Used by reads that carry no ticket.
 */
export function captureCurrentScopeCheck(
  datasetIds: readonly Dataset.Id[],
): () => boolean {
  const { sessionGeneration } = scopeState;
  const datasetEpochs = datasetIds.map(getDatasetEpoch);
  return () => {
    return (
      !scopeState.isSignedOut &&
      scopeState.sessionGeneration === sessionGeneration &&
      datasetIds.every((datasetId, index) => {
        return getDatasetEpoch(datasetId) === datasetEpochs[index];
      })
    );
  };
}

function _revokeForStatus(
  options: Readonly<{ datasetIds: readonly Dataset.Id[]; status: 401 | 403 }>,
): void {
  if (options.status === 401) {
    advanceSessionGeneration({
      reason: "revoke",
      invalidateAuthAndColumns: false,
      preserveAuthorizingDenial: true,
    });
    return;
  }
  options.datasetIds.forEach((datasetId) => {
    revokeDatasetScope({
      datasetId,
      reason: "revoke",
      preserveAuthorizingDenial: true,
    });
  });
}

/**
 * Ends the access a refusal proved lost. Does nothing for any other failure,
 * or when access already changed after the read began, since a late refusal
 * says nothing about the access held now.
 */
function _revokeAfterRefusal<Data>(
  options: RefusableAttemptOptions<Data> & Readonly<{ error: unknown }>,
): void {
  const { datasetIds, error, getQuery, isScopeCurrent } = options;
  const status = getRefusedReadStatusFromError(error);
  if (status === undefined || !isScopeCurrent()) {
    return;
  }
  void runWithAuthorizingLocationQuery({
    query: getQuery?.(),
    run: () => {
      _revokeForStatus({ datasetIds, status });
      return Promise.resolve();
    },
  });
}

async function _attemptRead<Data>(
  options: RefusableAttemptOptions<Data>,
): Promise<Data> {
  const { canAskAgain, isScopeCurrent, read } = options;
  const { tokenRefreshCount } = scopeState;
  try {
    return await read();
  } catch (error) {
    const isOutdated = isOutdatedRefusal({
      error,
      hasTokenRefreshed: scopeState.tokenRefreshCount !== tokenRefreshCount,
    });
    if (isOutdated && canAskAgain && isScopeCurrent()) {
      return await _attemptRead({ ...options, canAskAgain: false });
    }
    if (!isOutdated) {
      _revokeAfterRefusal({ ...options, error });
    }
    throw error;
  }
}

/**
 * Runs a read and ends the access it proves lost if the server refuses it: the
 * whole session on HTTP 401, or every dataset it named on HTTP 403, since the
 * refusal does not say which of them it was for. The failure is rethrown.
 *
 * A refusal is final only when it answers a request sent with the access and
 * the token held now. The Supabase client refreshes an expired token before it
 * sends a request, so a 401 is normally final at once. When access was granted
 * again or the token was refreshed while the request was pending, the read
 * runs once more and that answer counts.
 *
 * Used by the settings and found-location readers of `CatalogReads`, by
 * `readDatasetColumnsWithFallback` and `readNullableDatasetById`, by
 * `LocationReadScope.authorizeDatasetRead`, and by the two readers that skip
 * the query cache: `getLocatedDatasetBindings` and
 * `runBackgroundParquetTranscoding`.
 */
export function runRefusableRead<Data>(
  options: RefusableReadOptions<Data>,
): Promise<Data> {
  return _attemptRead({
    ...options,
    isScopeCurrent:
      options.isScopeCurrent ?? captureCurrentScopeCheck(options.datasetIds),
    canAskAgain: true,
  });
}
