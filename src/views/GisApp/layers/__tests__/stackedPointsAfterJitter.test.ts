import { describe, expect, it } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { makeFeatureCollectionFromRows } from "@/views/GisApp/layers/makeFeatureCollectionFromRows/makeFeatureCollectionFromRows";
import { makeLayerSpecFromMapLayer } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { spreadStackedPoints } from "@/views/GisApp/layers/spreadStackedPoints/spreadStackedPoints";

const MAP_SALT = "8f14e45f-ceea-467a-9575-1a1c0c1e7f3b";
const JITTER = { mode: "jitter", radiusMeters: 500 } as const;

/** Two rows at the Empire State Building, a public landmark. */
const LANDMARK_ROWS = [
  { lat: 40.7484, lon: -73.9857, case_id: "case-1" },
  { lat: 40.7484, lon: -73.9857, case_id: "case-2" },
];

const BINDING: MapLayer.GeoBindingColumnNames = {
  type: "latLngColumns",
  latitudeColumnName: "lat",
  longitudeColumnName: "lon",
};

function _getPosition(feature: GeoJSON.Feature | undefined): GeoJSON.Position {
  if (feature?.geometry.type !== "Point") {
    throw new Error("Expected a point feature");
  }
  return feature.geometry.coordinates;
}

describe("stacked points after the sensitivity policy", () => {
  it("fans a jittered stack out around its displaced point, never its true one", () => {
    const layer: MapLayer.T = {
      ...MapLayer.withSensitivity(MapLayer.makeEmpty("Cases"), JITTER),
      spreadsStackedPoints: true,
    };
    const { featureCollection: displaced } = makeFeatureCollectionFromRows({
      rows: LANDMARK_ROWS,
      binding: BINDING,
      propertyColumnNames: "all",
      sensitivity: JITTER,
      layerId: layer.id,
      jitterSalt: MAP_SALT,
    });
    const beforeDraw = structuredClone(displaced);
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection: displaced,
      stats: { valueDomain: undefined },
    });

    expect(displaced).toEqual(beforeDraw);
    expect(_getPosition(displaced.features[0])).toEqual(
      _getPosition(displaced.features[1]),
    );
    expect(_getPosition(displaced.features[0])).not.toEqual([
      -73.9857, 40.7484,
    ]);
    expect(spec.sources[MapLayerIds.toSourceId(layer.id)]?.data).toEqual(
      spreadStackedPoints({
        featureCollection: displaced,
        symbolRadiusPx: MapLayer.defaultSymbolRadius,
      }),
    );
  });
});
