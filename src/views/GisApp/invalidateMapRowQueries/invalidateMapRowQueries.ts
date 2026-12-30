import type { QueryClient, QueryKey } from "@tanstack/react-query";

/** Second element of every map layer data query key, after the workspace. */
const MAP_LAYER_DATA_KEY_MARKER = "mapLayerData";

/** First element of every other map query key that names dataset rows. */
const MAP_ROW_KEY_MARKERS: ReadonlySet<unknown> = new Set([
  "mapTimeExtent",
  "mapLayerFeatureList",
  "mapLayerFeatureCount",
  "geometry-binding-sample",
]);

/**
 * Whether a query key belongs to a map query that draws, lists, counts,
 * time-bounds, or samples dataset rows.
 */
function _isMapRowQueryKey(queryKey: QueryKey): boolean {
  return (
    queryKey[1] === MAP_LAYER_DATA_KEY_MARKER ||
    MAP_ROW_KEY_MARKERS.has(queryKey[0])
  );
}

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
      return _isMapRowQueryKey(query.queryKey);
    },
  });
}
