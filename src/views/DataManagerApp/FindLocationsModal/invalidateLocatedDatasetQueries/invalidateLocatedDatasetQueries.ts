import { refreshLocatedDataset } from "@/lib/datasetLocations/refreshLocatedDataset/refreshLocatedDataset";
import type { RefreshLocatedDatasetContext } from "@/lib/datasetLocations/refreshLocatedDataset/refreshLocatedDataset";
import type { QueryClient } from "@tanstack/react-query";

/**
 * Brings every view of a dataset's locations up to date after this person
 * saved its settings, moved a location by hand, or finished a run. Pass the
 * ticket captured before the save, and a `jobId` only for a finished run.
 *
 * Rejects when the views could not be brought up to date, so do not report a
 * change as shown until this resolves.
 */
export function invalidateLocatedDatasetQueries(
  queryClient: QueryClient,
  context: RefreshLocatedDatasetContext,
): Promise<void> {
  return refreshLocatedDataset(queryClient, context);
}
