import type { MapLayerQueryState } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData";

/** One square polygon with no properties. */
export const POLYGON_COLLECTION: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id: 0,
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
            [0, 0],
          ],
        ],
      },
      properties: {},
    },
  ],
};

/** A settled spatial query state that holds `featureCollection`. */
export function makeReadyQueryState(
  featureCollection: GeoJSON.FeatureCollection,
): MapLayerQueryState {
  return {
    data: {
      type: "spatial",
      featureCollection,
      diagnostics: {
        sourceCount: featureCollection.features.length,
        parsedCount: featureCollection.features.length,
        invalidCount: 0,
        observedFamilies: ["polygon"],
        hasMixedFamilies: false,
      },
    },
    isLoading: false,
    isRefreshing: false,
    error: undefined,
    refetch: () => {
      return undefined;
    },
  };
}
