import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { Logger } from "@/utils/Logger";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import { invalidateMapRowQueries } from "@/views/GisApp/invalidateMapRowQueries/invalidateMapRowQueries";
import type { QueryClient } from "@tanstack/react-query";

/**
 * Makes the next query that reads a just-saved virtual dataset see its new
 * SQL in this tab: drops the cached virtual dataset records QETL reads the
 * SQL from, and marks every query that shows dataset rows stale, map layers
 * included, so a data query whose own SQL ran before the save runs again. A
 * data query whose SQL writes is left alone. Called by
 * `DataExplorerOpenDatasetMenuItems` once its Save item has saved the SQL.
 *
 * Logs a failure instead of throwing it: the dataset is already saved.
 */
export async function refreshQueriesAfterVirtualDatasetSave(
  queryClient: QueryClient,
): Promise<void> {
  try {
    // Removed, not invalidated: QETL reads `raw_sql` with `ensureQueryData`,
    // which serves cached data even after an invalidation.
    queryClient.removeQueries({
      queryKey: [VirtualDatasetClient.getClientName()],
    });
    // In parallel: marking the map queries stale must not wait for an
    // active data query to finish re-running, or a map opened meanwhile
    // can still act on the rows from before the save.
    await Promise.all([
      invalidateDatasetRowQueries(queryClient),
      invalidateMapRowQueries(queryClient),
    ]);
  } catch (error) {
    Logger.error(error, {
      devMsg: "Refreshing queries after a virtual dataset save failed",
    });
  }
}
