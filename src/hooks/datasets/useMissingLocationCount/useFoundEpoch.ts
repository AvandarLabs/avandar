import { notifyManager, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/**
 * Gives `useCountQuery` the cached found-location version so it can identify
 * outdated counts without fetching rows.
 */
export function useFoundEpoch(datasetId: Dataset.Id): number | undefined {
  const cache = useQueryClient().getQueryCache();
  return useSyncExternalStore(
    // Batched, so that it changes in the same render as what shows the rows.
    (onChange) => {
      return cache.subscribe(notifyManager.batchCalls(onChange));
    },
    () => {
      const query = cache.find(CatalogReads.getFoundLocationsQuery(datasetId));
      const proof = query && LocationSnapshots.getProof(query);
      return proof && LocationSnapshots.isConsumptionProofCurrent(proof)
        ? proof.foundEpoch
        : undefined;
    },
  );
}
