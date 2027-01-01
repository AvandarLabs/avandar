import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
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

/** The Empire State Building, a public landmark. */
const LANDMARK: GeoJSON.Position = [-73.9857, 40.7484];

/** Two points on the same coordinates, each with its own case id. */
export function makeStackedCollection(): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: [0, 1].map((featureId): GeoJSON.Feature => {
      return {
        type: "Feature",
        id: featureId,
        geometry: { type: "Point", coordinates: [...LANDMARK] },
        properties: { case_id: `case-${featureId}` },
      };
    }),
  };
}

/** Supplies a clustered snapshot layer and query state for spread tests. */
export function makeSpreadLayerFixture(
  inputFeatures: GeoJSON.FeatureCollection,
): { layer: MapLayer.T; queryState: MapLayerQueryState } {
  const layer: MapLayer.T = {
    ...createQueryableLayer(),
    spreadsStackedPoints: true,
    symbology: {
      type: "cluster",
      radiusPx: MapLayer.defaultClusterRadiusPx,
      color: { type: "single", color: "#3b82f6" },
      stroke: { width: 1, color: "#ffffff" },
    },
  };
  const queryState: MapLayerQueryState = {
    data: {
      type: "snapshot",
      featureCollection: inputFeatures,
      aggregation: undefined,
    },
    isLoading: false,
    isRefreshing: false,
    error: undefined,
    refetch: () => {
      return undefined;
    },
  };
  return { layer, queryState };
}
