import { getIsOnline } from "@avandar/browser-utils";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import type { QueryClient } from "@tanstack/react-query";

/**
 * Forgets every cached `VirtualDataset` record, so the next read of a virtual
 * dataset's SQL asks the server. Invalidating them is not enough: QETL reads
 * them with `ensureQueryData`, which serves cached data after an invalidation.
 *
 * Reads that are still running finish first, because removing one fails
 * everything that waits for it. A read that starts later is left alone. While
 * the browser is offline the records stay: they are the only copy of the SQL.
 */
export async function forgetVirtualDatasetRecords(
  queryClient: QueryClient,
): Promise<void> {
  if (!getIsOnline()) {
    return;
  }
  const queryKey = [VirtualDatasetClient.getClientName()];
  const runningReads = queryClient
    .getQueryCache()
    .findAll({ queryKey, fetchStatus: "fetching" });
  await Promise.allSettled(
    runningReads.map((query) => {
      return query.promise;
    }),
  );
  queryClient.removeQueries({ queryKey, fetchStatus: "idle" });
}
