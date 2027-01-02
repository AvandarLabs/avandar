import { MapLayerModule } from "$/models/AvaMap/MapLayer/MapLayerModule/MapLayerModule";
import { getBoundsFromFeatureCollection } from "@/views/GisApp/layers/getBoundsFromFeatureCollection/getBoundsFromFeatureCollection";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";
import type { MapBounds } from "@/views/GisApp/layers/getBoundsFromFeatureCollection/getBoundsFromFeatureCollection";
import type {
  MapLayerSpec,
  MapSpec,
} from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/MapSpec.types";

const PREVIEW_SOURCE_ID = "find-locations-preview";
const PIN_OUTLINE_COLOR = "#ffffff";

const PREVIEW_LAYERS: readonly MapLayerSpec[] = [
  {
    id: `${PREVIEW_SOURCE_ID}-pins`,
    type: "circle",
    source: PREVIEW_SOURCE_ID,
    paint: {
      "circle-radius": 9,
      "circle-color": MapLayerModule.defaultSymbolColor,
      "circle-stroke-width": 1.5,
      "circle-stroke-color": PIN_OUTLINE_COLOR,
    },
  },
  {
    id: `${PREVIEW_SOURCE_ID}-numbers`,
    type: "symbol",
    source: PREVIEW_SOURCE_ID,
    paint: { "text-color": PIN_OUTLINE_COLOR },
    layout: {
      "text-field": ["get", "pinNumber"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 11,
      // Two samples can share a point, and a hidden number would leave a pin
      // that no list entry explains.
      "text-allow-overlap": true,
    },
  },
];

function _makePinFeatures(
  results: readonly PreviewResult[],
): Array<GeoJSON.Feature<GeoJSON.Point>> {
  return results.flatMap((result, index) => {
    return result.kind === "matched"
      ? [
          {
            type: "Feature" as const,
            geometry: {
              type: "Point" as const,
              coordinates: [result.longitude, result.latitude],
            },
            properties: { pinNumber: String(index + 1) },
          },
        ]
      : [];
  });
}

/**
 * Builds the small map on the "Preview" page: one pin per matched sample,
 * numbered by the sample's place in the list beside it, and the bounds that
 * frame the pins. The bounds are undefined when no sample matched.
 */
export function makePreviewMapSpecAndBoundsFromResults(
  results: readonly PreviewResult[],
): {
  spec: MapSpec;
  bounds: MapBounds | undefined;
} {
  const pins: GeoJSON.FeatureCollection<GeoJSON.Point> = {
    type: "FeatureCollection",
    features: _makePinFeatures(results),
  };
  return {
    spec: {
      sources: { [PREVIEW_SOURCE_ID]: { type: "geojson", data: pins } },
      layers: PREVIEW_LAYERS,
    },
    bounds: getBoundsFromFeatureCollection(pins),
  };
}
