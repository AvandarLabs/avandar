import { prop, propEq } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { getAddressSearchBiasFromGisAppState } from "@/views/GisApp/places/getAddressSearchBiasFromGisAppState/getAddressSearchBiasFromGisAppState";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { MapLayerViewState } from "@/views/GisApp/layers/MapLayerViewState.types";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { GeocodeBiasBox } from "@sbfn/geocode/GeocoderProvider.types";
import type { Map as MapLibreMap } from "maplibre-gl";

/** Tests viewport bias against actually rendered dataset layers. */

const NEW_YORK_BOUNDS = { west: -74.3, south: 40.4, east: -73.6, north: 40.9 };
const LIMA_BOUNDS = { west: -77.3, south: -12.3, east: -76.8, north: -11.8 };
const DATASET_LAYER_ID = uuid<MapLayer.Id>();
const CLUSTER_LAYER = {
  id: MapLayerIds.toLayerId(DATASET_LAYER_ID),
  source: MapLayerIds.toSourceId(DATASET_LAYER_ID),
};
const COUNT_LAYER = {
  id: MapLayerIds.getClusterCountLayerIdFromLayerId(DATASET_LAYER_ID),
  source: CLUSTER_LAYER.source,
};
const ANNOTATION_LAYER = {
  id: MapLayerIds.annotationFillLayer,
  source: MapLayerIds.annotationSource,
};
const CLUSTER_FEATURE = {
  layer: CLUSTER_LAYER,
  properties: { cluster_id: 1, point_count: 5 },
};

/** Fanned-out points, which draw from their own source past cluster zoom. */
const SPREAD_LAYER = {
  id: MapLayerIds.getSpreadLayerIdFromLayerId(DATASET_LAYER_ID),
  source: MapLayerIds.toSpreadSourceId(DATASET_LAYER_ID),
};

type FixtureOptions = {
  datasetStatus?: MapLayerViewState["status"];
  isVisible?: boolean;
  hasDataset?: boolean;
  hasInstalledDataset?: boolean;
  hasRenderedCluster?: boolean;
};

type App = Pick<GisAppState, "mapInstance" | "mapConfig" | "layerViewStates">;

function _createFixture({
  datasetStatus = "ready",
  isVisible = true,
  hasDataset = true,
  hasInstalledDataset = true,
  hasRenderedCluster = true,
}: FixtureOptions = {}) {
  const dataset = createPartialDoubleForTest<MapLayer.T>({
    id: DATASET_LAYER_ID,
    isVisible,
  });
  const styleLayers = [
    { id: "water", source: "openmaptiles" },
    ANNOTATION_LAYER,
    { id: "address-preview", source: "address-preview" },
    ...(hasInstalledDataset ? [CLUSTER_LAYER, COUNT_LAYER] : []),
  ];
  const map = _createMap({ styleLayers, hasRenderedCluster });
  const app: App = {
    mapInstance: createPartialDoubleForTest<App["mapInstance"]>({
      mapRef: { current: createPartialDoubleForTest<MapLibreMap>(map) },
      styleLoadCount: 1,
      isStyleSwapPendingRef: { current: false },
    }),
    mapConfig: createPartialDoubleForTest<App["mapConfig"]>({
      layers: hasDataset ? [dataset] : [],
    }),
    layerViewStates: new Map([
      [
        DATASET_LAYER_ID,
        createPartialDoubleForTest<MapLayerViewState>({
          status: datasetStatus,
        }),
      ],
    ]),
  };
  return { app, map, styleLayers };
}

function _createMap({
  styleLayers,
  hasRenderedCluster,
}: Readonly<{
  styleLayers: Array<{ id: string; source: string }>;
  hasRenderedCluster: boolean;
}>) {
  const renderedFeatures = [
    { layer: ANNOTATION_LAYER, properties: {} },
    ...(hasRenderedCluster ? [CLUSTER_FEATURE] : []),
  ];
  return {
    getBounds: vi.fn(() => {
      return _createBounds(NEW_YORK_BOUNDS);
    }),
    isStyleLoaded: vi.fn(() => {
      return true;
    }),
    getLayersOrder: () => {
      return styleLayers.map(prop("id"));
    },
    getLayer: (id: string) => {
      return styleLayers.find(propEq("id", id));
    },
    queryRenderedFeatures: vi.fn((options: { layers: string[] }) => {
      return renderedFeatures.filter((feature) => {
        return options.layers.includes(feature.layer.id);
      });
    }),
  };
}

function _createBounds(box: GeocodeBiasBox) {
  return {
    getWest: () => {
      return box.west;
    },
    getSouth: () => {
      return box.south;
    },
    getEast: () => {
      return box.east;
    },
    getNorth: () => {
      return box.north;
    },
  };
}

describe("getAddressSearchBiasFromGisAppState", () => {
  it("does not prefer annotations on a map without a dataset", () => {
    const { app, map } = _createFixture({
      hasDataset: false,
      hasInstalledDataset: false,
      hasRenderedCluster: false,
    });
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
    expect(map.queryRenderedFeatures).not.toHaveBeenCalled();
  });

  it("does not prefer a configured dataset without visible features", () => {
    const { app, map } = _createFixture({ hasRenderedCluster: false });
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
    expect(map.queryRenderedFeatures).toHaveBeenCalledWith({
      layers: [CLUSTER_LAYER.id, COUNT_LAYER.id],
    });
  });

  it.each([
    { datasetStatus: "loading" },
    { datasetStatus: "empty" },
    { datasetStatus: "error" },
    { datasetStatus: "unbound" },
    { isVisible: false },
    { hasInstalledDataset: false },
  ] satisfies FixtureOptions[])(
    "excludes ineligible dataset layers even if their features linger: %j",
    (options) => {
      const { app, map } = _createFixture(options);
      expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
      expect(map.queryRenderedFeatures).not.toHaveBeenCalled();
    },
  );

  it("returns the new viewport after panning with a rendered cluster", () => {
    const { app, map } = _createFixture();
    expect(getAddressSearchBiasFromGisAppState(app)).toEqual(NEW_YORK_BOUNDS);
    map.getBounds.mockReturnValue(_createBounds(LIMA_BOUNDS));
    expect(getAddressSearchBiasFromGisAppState(app)).toEqual(LIMA_BOUNDS);
    expect(map.queryRenderedFeatures).toHaveBeenNthCalledWith(2, {
      layers: [CLUSTER_LAYER.id, COUNT_LAYER.id],
    });
  });

  it("prefers a previously off-screen dataset after a pan brings it into view", () => {
    const { app, map } = _createFixture({ hasRenderedCluster: false });
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
    map.getBounds.mockReturnValue(_createBounds(LIMA_BOUNDS));
    map.queryRenderedFeatures.mockReturnValueOnce([CLUSTER_FEATURE]);
    expect(getAddressSearchBiasFromGisAppState(app)).toEqual(LIMA_BOUNDS);
  });

  it("prefers the current view when only fanned-out points render", () => {
    const { app, map, styleLayers } = _createFixture();
    styleLayers.push(SPREAD_LAYER);
    map.queryRenderedFeatures.mockImplementationOnce((options) => {
      return options.layers.includes(SPREAD_LAYER.id)
        ? [{ layer: SPREAD_LAYER, properties: {} }]
        : [];
    });

    expect(getAddressSearchBiasFromGisAppState(app)).toEqual(NEW_YORK_BOUNDS);
  });

  it.each([
    { datasetStatus: "loading" },
    { datasetStatus: "empty" },
    { isVisible: false },
    { hasDataset: false },
  ] satisfies FixtureOptions[])(
    "excludes an ineligible layer's fanned-out points: %j",
    (options) => {
      const { app, map, styleLayers } = _createFixture(options);
      styleLayers.push(SPREAD_LAYER);

      expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
      expect(map.queryRenderedFeatures).not.toHaveBeenCalled();
    },
  );

  it("uses layer source identity even when a layer id looks eligible", () => {
    const { app, map, styleLayers } = _createFixture();
    styleLayers.splice(styleLayers.indexOf(CLUSTER_LAYER), 1, {
      id: CLUSTER_LAYER.id,
      source: MapLayerIds.annotationSource,
    });
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
    expect(map.queryRenderedFeatures).toHaveBeenCalledWith({
      layers: [COUNT_LAYER.id],
    });
  });

  it("returns worldwide search when no map is mounted", () => {
    const { app } = _createFixture();
    app.mapInstance.mapRef.current = undefined;
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
  });

  it("skips viewport queries before the style loads", () => {
    const { app, map } = _createFixture();
    map.isStyleLoaded.mockReturnValue(false);
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
    expect(map.queryRenderedFeatures).not.toHaveBeenCalled();
  });

  it("skips a map before its first style.load event", () => {
    const { app, map } = _createFixture();
    app.mapInstance.styleLoadCount = 0;
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
    expect(map.queryRenderedFeatures).not.toHaveBeenCalled();
  });

  it("skips an in-flight basemap swap while an old style still exists", () => {
    const { app, map } = _createFixture();
    app.mapInstance.isStyleSwapPendingRef.current = true;
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
    expect(map.queryRenderedFeatures).not.toHaveBeenCalled();
  });

  it("falls back worldwide when the style starts reloading during query", () => {
    const { app, map } = _createFixture();
    map.queryRenderedFeatures.mockImplementationOnce(() => {
      map.isStyleLoaded.mockReturnValue(false);
      return [CLUSTER_FEATURE];
    });
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
  });

  it("falls back worldwide when queried layers are replaced", () => {
    const { app, map, styleLayers } = _createFixture();
    map.queryRenderedFeatures.mockImplementationOnce(() => {
      const replacement = styleLayers.map((layer) => {
        return { ...layer };
      });
      styleLayers.splice(0, styleLayers.length, ...replacement);
      return [CLUSTER_FEATURE];
    });
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
  });

  it("falls back worldwide when the queried map is removed", () => {
    const { app, map } = _createFixture();
    map.queryRenderedFeatures.mockImplementationOnce(() => {
      app.mapInstance.mapRef.current = undefined;
      return [CLUSTER_FEATURE];
    });
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
  });

  it("falls back worldwide when a viewport query throws", () => {
    const { app, map } = _createFixture();
    map.queryRenderedFeatures.mockImplementationOnce(() => {
      throw new Error("Style changed");
    });
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
  });

  it.each([
    { west: -181 },
    { east: 181 },
    { west: 170, east: -170 },
    { west: -180, east: 180 },
    { west: -360, east: 0 },
    { south: -91 },
    { north: 91 },
    { west: Number.NaN },
    { north: Number.POSITIVE_INFINITY },
    { west: NEW_YORK_BOUNDS.east },
    { north: NEW_YORK_BOUNDS.south },
    { south: 45, north: 40 },
  ])("falls back worldwide for invalid bounds: %j", (overrides) => {
    const { app, map } = _createFixture();
    map.getBounds.mockReturnValue(
      _createBounds({ ...NEW_YORK_BOUNDS, ...overrides }),
    );
    expect(getAddressSearchBiasFromGisAppState(app)).toBeUndefined();
  });
});
