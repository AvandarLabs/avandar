import type { QueryClient } from "@tanstack/react-query";

/** First element of map query keys (other than `mapLayerData`) for rows. */
const MAP_ROW_KEY_MARKERS: ReadonlySet<unknown> = new Set([
  "mapTimeExtent",
  "mapLayerFeatureList",
  "mapLayerFeatureCount",
  "geometry-binding-sample",
]);

/**
 * Marks every map query that shows dataset rows stale, so the next map view
 * re-runs it against the current rows. Use it when rows a map may read have
 * changed while no map is on screen, for example after a virtual dataset's
 * SQL is saved.
 */
export async function invalidateMapRowQueries(
  queryClient: QueryClient,
): Promise<void> {
  // Nothing is cancelled: each of these queries passes on its abort signal, so
  // leaving the map already stopped any run still in flight.
  await queryClient.invalidateQueries({
    predicate: (query) => {
      return (
        query.queryKey[1] === "mapLayerData" ||
        MAP_ROW_KEY_MARKERS.has(query.queryKey[0])
      );
    },
  });
}
