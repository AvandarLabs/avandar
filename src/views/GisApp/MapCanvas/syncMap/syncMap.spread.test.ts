import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { makeLayerSpecFromMapLayer } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer";
import { makeMapSpecFromLayerSpecs } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeMapSpecFromLayerSpecs";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { syncMap } from "@/views/GisApp/MapCanvas/syncMap/syncMap";
import {
  asMapLibreMap,
  createFakeMap,
  emptySpec,
} from "@/views/GisApp/MapCanvas/syncMap/syncMap.fixtures";
import type { MapSpec } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/MapSpec.types";

/** Two rows at the Empire State Building, a public landmark. */
const STACKED_POINTS: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [0, 1].map((featureId): GeoJSON.Feature => {
    return {
      type: "Feature",
      id: featureId,
      geometry: { type: "Point", coordinates: [-73.9857, 40.7484] },
      properties: {},
    };
  }),
};

const CLUSTER_LAYER: MapLayer.T = {
  ...MapLayer.makeEmpty("Cases"),
  symbology: {
    type: "cluster",
    radiusPx: MapLayer.defaultClusterRadiusPx,
    color: { type: "single", color: "#3b82f6" },
    stroke: { width: 1, color: "#ffffff" },
  },
};

const LAYER_ABOVE = MapLayer.makeEmpty("Schools");

function _makeSpec(spreadsStackedPoints: boolean): MapSpec {
  return makeMapSpecFromLayerSpecs(
    [{ ...CLUSTER_LAYER, spreadsStackedPoints }, LAYER_ABOVE].map((layer) => {
      return makeLayerSpecFromMapLayer({
        layer,
        featureCollection: STACKED_POINTS,
        stats: { valueDomain: undefined },
      });
    }),
  );
}

/** A fake map that also keeps the bottom-to-top order of its layers. */
function _createOrderedMap() {
  const map = createFakeMap();
  const order: string[] = [];
  const drop = (layerId: string): void => {
    const index = order.indexOf(layerId);
    if (index >= 0) {
      order.splice(index, 1);
    }
  };
  const add = map.addLayer.getMockImplementation();
  const remove = map.removeLayer.getMockImplementation();
  map.addLayer.mockImplementation((layer: { id: string; type: string }) => {
    add?.(layer);
    order.push(layer.id);
  });
  map.removeLayer.mockImplementation((layerId: string) => {
    remove?.(layerId);
    drop(layerId);
  });
  map.moveLayer.mockImplementation((layerId: string) => {
    drop(layerId);
    order.push(layerId);
  });
  return { map, order };
}

describe("syncMap fanned-out points", () => {
  it("adds and removes the spread layer without disturbing layer order", () => {
    const { map, order } = _createOrderedMap();
    const plain = _makeSpec(false);
    const spread = _makeSpec(true);
    const spreadSourceId = MapLayerIds.toSpreadSourceId(CLUSTER_LAYER.id);
    const spreadLayerId = MapLayerIds.getSpreadLayerIdFromLayerId(
      CLUSTER_LAYER.id,
    );
    const sync = (
      specs: Readonly<{ previousSpec: MapSpec; nextSpec: MapSpec }>,
    ): void => {
      syncMap({ map: asMapLibreMap(map), ...specs });
    };
    sync({ previousSpec: emptySpec, nextSpec: plain });

    sync({ previousSpec: plain, nextSpec: spread });

    expect(order).toEqual(spread.layers.map(prop("id")));
    expect(order.indexOf(spreadLayerId)).toBeLessThan(
      order.indexOf(MapLayerIds.toLayerId(LAYER_ABOVE.id)),
    );
    expect(map.getSource(spreadSourceId)).toBeDefined();

    sync({ previousSpec: spread, nextSpec: plain });

    expect(order).toEqual(plain.layers.map(prop("id")));
    expect(map.getLayer(spreadLayerId)).toBeUndefined();
    expect(map.getSource(spreadSourceId)).toBeUndefined();
  });
});
