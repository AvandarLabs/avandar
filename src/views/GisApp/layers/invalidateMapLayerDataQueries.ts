import type { QueryClient } from "@tanstack/react-query";

/** Second element of every map layer data query key. */
const MAP_LAYER_DATA_KEY_MARKER = "mapLayerData";

/** Marks every map layer's rows stale, so the layers on screen re-run. */
export async function invalidateMapLayerDataQueries(
  queryClient: QueryClient,
): Promise<void> {
  await queryClient.invalidateQueries({
    predicate: (query) => {
      return query.queryKey[1] === MAP_LAYER_DATA_KEY_MARKER;
    },
  });
}
