import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { runWithAuthorizingLocationQuery } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryScopeRecords";
import {
  advanceSessionGeneration,
  getDatasetEpoch,
  revokeDatasetScope,
  scopeState,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RevokeAfterRefusedReadOptions } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";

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
 * Ends the access a refused read proved lost: the whole session on HTTP 401,
 * or every dataset it named on HTTP 403, since the refusal does not say which
 * of them it was for. Does nothing for any other failure, or when access
 * already changed after the read began, since a late refusal says nothing about
 * the access held now.
 */
export function revokeAfterRefusedRead(
  options: RevokeAfterRefusedReadOptions,
): void {
  const { datasetIds, error, isScopeCurrent, query } = options;
  const status = getRefusedReadStatusFromError(error);
  if (status === undefined || !isScopeCurrent()) {
    return;
  }
  void runWithAuthorizingLocationQuery({
    query,
    run: () => {
      _revokeForStatus({ datasetIds, status });
      return Promise.resolve();
    },
  });
}
