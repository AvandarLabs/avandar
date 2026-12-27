import { getIsOnline } from "@avandar/browser-utils";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import type { QueryClient } from "@tanstack/react-query";

/**
 * Forgets every cached `VirtualDataset` record, so the next read of a virtual
 * dataset's SQL asks the server. Invalidating them is not enough: QETL reads
 * them with `ensureQueryData`, which serves cached data after an invalidation.
 *
 * Reads that are still running finish first, because removing one fails
 * everything that waits for it. Paused reads and reads that start later are
 * left alone. While offline, cached records stay available unless the caller
 * supplies local records.
 */
export async function forgetVirtualDatasetRecords(
  queryClient: QueryClient,
  options: Readonly<{ localRecords?: boolean }> = {},
): Promise<void> {
  if (!options.localRecords && !getIsOnline()) {
    return;
  }
  const queryKey = [VirtualDatasetClient.getClientName()];
  const runningReads = queryClient
    .getQueryCache()
    .findAll({ queryKey, fetchStatus: "fetching" });
  const pausedReads = new Set<(typeof runningReads)[number]>();
  await Promise.all(
    runningReads.map((query) => {
      return new Promise<void>((resolve) => {
        const finish = (): void => {
          unsubscribe();
          resolve();
        };
        const unsubscribe = queryClient.getQueryCache().subscribe(() => {
          if (query.state.fetchStatus === "paused") {
            pausedReads.add(query);
            finish();
          }
        });
        void Promise.resolve(query.promise).then(finish, finish);
      });
    }),
  );
  if (!options.localRecords && !getIsOnline()) {
    return;
  }
  queryClient.removeQueries({
    queryKey,
    fetchStatus: "idle",
    predicate: (query) => {
      return !pausedReads.has(query);
    },
  });
}
