// @vitest-environment happy-dom
import { objectKeys } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { makeLayerSpecFromMapLayer } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer";
import { CLUSTER_AUTO_THRESHOLD } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer.constants";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapInstanceRefs } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type { LatestMapValues } from "@/views/GisApp/MapCanvas/useLatestMapValues";

const { eventHandlers, mapConstructorMock, mapLibreMapMock } = vi.hoisted(
  () => {
    const handlers: Record<string, ((event: unknown) => void) | undefined> = {};
    const liveMapMock = {
      addControl: vi.fn(),
      easeTo: vi.fn(),
      getLayer: vi.fn(),
      getSource: vi.fn(),
      getZoom: vi.fn(() => {
        return 8;
      }),
      off: vi.fn(),
      on: vi.fn((eventName: string, handler: (event: unknown) => void) => {
        handlers[eventName] = handler;
      }),
      queryRenderedFeatures: vi.fn(),
      remove: vi.fn(),
    };
    const constructMapMock = vi.fn(function mapConstructor() {
      return liveMapMock;
    });
    return {
      eventHandlers: handlers,
      mapConstructorMock: constructMapMock,
      mapLibreMapMock: liveMapMock,
    };
  },
);

vi.mock("maplibre-gl", () => {
  return {
    Map: mapConstructorMock,
    NavigationControl: vi.fn(),
  };
});

const { EMPTY_MAP_SPEC, MapInstanceHelpers } =
  await import("@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers");

const basemap: AvaMapConfig.Basemap = {
  type: "builtIn",
  style: "avandar",
};

function attachMapWithLatestValues(latestValues: LatestMapValues): void {
  const instanceRefs: MapInstanceRefs = {
    mapRef: { current: undefined },
    appliedSpecRef: { current: EMPTY_MAP_SPEC },
    appliedStyleKeyRef: { current: undefined },
    isStyleSwapPendingRef: { current: false },
  };

  MapInstanceHelpers.attach({
    basemap,
    container: document.createElement("div"),
    emptySpec: EMPTY_MAP_SPEC,
    instanceRefs,
    latestValues,
    setStyleLoadCount: vi.fn(),
    view: { center: [0, 0], zoom: 1 },
  });
}

describe("MapInstanceHelpers map click", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    objectKeys(eventHandlers).forEach((eventName) => {
      delete eventHandlers[eventName];
    });
  });

  it("opens the cluster feature table on click instead of zooming", () => {
    const clusterFeature = {
      type: "Feature",
      geometry: { type: "Point", coordinates: [-73.9, 40.7] },
      properties: { cluster_id: 42, point_count: 100 },
      layer: { id: "ava-map-layer-clinics" },
      source: "ava-map-source-clinics",
    };
    mapLibreMapMock.getLayer.mockReturnValue({ id: "ava-map-layer-clinics" });
    mapLibreMapMock.queryRenderedFeatures.mockReturnValue([clusterFeature]);
    const onFeatureClick = vi.fn();
    const onClusterClick = vi.fn();
    attachMapWithLatestValues({
      basemapRef: { current: basemap },
      interactiveLayerIdsRef: {
        current: ["ava-map-layer-clinics", "ava-map-layer-clinics-unclustered"],
      },
      onFeatureClickRef: { current: onFeatureClick },
      onClusterClickRef: { current: onClusterClick },
      mapToolModeRef: { current: { type: "pan" } },
    });

    eventHandlers.click?.({ point: { x: 10, y: 12 } });

    expect(onClusterClick).toHaveBeenCalledWith({
      sourceId: "ava-map-source-clinics",
      clusterId: 42,
      pointCount: 100,
      coordinates: [-73.9, 40.7],
      layerId: "ava-map-layer-clinics",
    });
    expect(mapLibreMapMock.easeTo).not.toHaveBeenCalled();
    expect(mapLibreMapMock.getSource).not.toHaveBeenCalled();
    expect(onFeatureClick).not.toHaveBeenCalled();
  });

  it("opens the cluster feature table for a layer that auto-clustered past the threshold, not just an explicit cluster symbology", () => {
    // Builds the real layer/source ids and cluster source shape that
    // `makeLayerSpecFromMapLayer` produces once a plain `circle` layer's
    // feature count crosses `CLUSTER_AUTO_THRESHOLD`, so this pins the click
    // behaviour for the auto-cluster path specifically rather than only
    // exercising a hand-typed id that happens to look like one.
    const layer = MapLayer.makeEmpty("Cases");
    const featureCollection: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: Array.from(
        { length: CLUSTER_AUTO_THRESHOLD + 1 },
        (_, index) => {
          return {
            type: "Feature" as const,
            id: index,
            geometry: { type: "Point" as const, coordinates: [0, 0] },
            properties: {},
          };
        },
      ),
    };
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection,
      stats: { valueDomain: undefined },
    });
    const sourceId = `ava-map-source-${layer.id}`;
    expect(spec.sources[sourceId]).toMatchObject({ cluster: true });
    const clusterCircleLayerId = spec.layers[0]?.id;
    const unclusteredLayerId = spec.layers[2]?.id;

    const clusterFeature = {
      type: "Feature",
      geometry: { type: "Point", coordinates: [-73.9, 40.7] },
      properties: { cluster_id: 42, point_count: 15_000 },
      layer: { id: clusterCircleLayerId },
      source: sourceId,
    };
    mapLibreMapMock.getLayer.mockReturnValue({ id: clusterCircleLayerId });
    mapLibreMapMock.queryRenderedFeatures.mockReturnValue([clusterFeature]);
    const onFeatureClick = vi.fn();
    const onClusterClick = vi.fn();
    attachMapWithLatestValues({
      basemapRef: { current: basemap },
      interactiveLayerIdsRef: {
        current: [clusterCircleLayerId, unclusteredLayerId].filter(
          (id): id is string => {
            return id !== undefined;
          },
        ),
      },
      onFeatureClickRef: { current: onFeatureClick },
      onClusterClickRef: { current: onClusterClick },
      mapToolModeRef: { current: { type: "pan" } },
    });

    eventHandlers.click?.({ point: { x: 10, y: 12 } });

    expect(onClusterClick).toHaveBeenCalledWith({
      sourceId,
      clusterId: 42,
      pointCount: 15_000,
      coordinates: [-73.9, 40.7],
      layerId: clusterCircleLayerId,
    });
    expect(mapLibreMapMock.easeTo).not.toHaveBeenCalled();
    expect(onFeatureClick).not.toHaveBeenCalled();
  });

  it("does nothing when heatmap layers are excluded from hit testing", () => {
    const onFeatureClick = vi.fn();
    const onClusterClick = vi.fn();
    attachMapWithLatestValues({
      basemapRef: { current: basemap },
      interactiveLayerIdsRef: { current: [] },
      onFeatureClickRef: { current: onFeatureClick },
      onClusterClickRef: { current: onClusterClick },
      mapToolModeRef: { current: { type: "pan" } },
    });

    eventHandlers.click?.({ point: { x: 10, y: 12 } });

    expect(mapLibreMapMock.queryRenderedFeatures).not.toHaveBeenCalled();
    expect(onFeatureClick).not.toHaveBeenCalled();
    expect(onClusterClick).not.toHaveBeenCalled();
    expect(mapLibreMapMock.easeTo).not.toHaveBeenCalled();
  });

  it("does not inspect features when the map tool mode is not pan", () => {
    const onFeatureClick = vi.fn();
    const onClusterClick = vi.fn();
    mapLibreMapMock.getLayer.mockReturnValue({ id: "ava-map-layer-clinics" });
    attachMapWithLatestValues({
      basemapRef: { current: basemap },
      interactiveLayerIdsRef: { current: ["ava-map-layer-clinics"] },
      onFeatureClickRef: { current: onFeatureClick },
      onClusterClickRef: { current: onClusterClick },
      mapToolModeRef: { current: { type: "aoi" } },
    });

    eventHandlers.click?.({ point: { x: 10, y: 12 } });

    expect(mapLibreMapMock.queryRenderedFeatures).not.toHaveBeenCalled();
    expect(onFeatureClick).not.toHaveBeenCalled();
    expect(onClusterClick).not.toHaveBeenCalled();
  });
});

describe("MapInstanceHelpers map click on stacked features", () => {
  const makeHit = (
    options: Readonly<{
      layerId: string;
      geometry?: GeoJSON.Geometry;
      properties?: GeoJSON.GeoJsonProperties;
    }>,
  ) => {
    const { layerId } = options;
    return {
      type: "Feature" as const,
      geometry: options.geometry ?? {
        type: "Point" as const,
        coordinates: [-73.9, 40.7],
      },
      properties: options.properties ?? {},
      layer: { id: layerId },
      source: `source-${layerId}`,
    };
  };
  const makePoint = ({
    layerId,
    longitude,
  }: Readonly<{ layerId: string; longitude: number }>) => {
    return makeHit({
      layerId,
      geometry: { type: "Point", coordinates: [longitude, 40.7] },
    });
  };
  const top = makePoint({ layerId: "top", longitude: -73.9 });
  const second = makePoint({ layerId: "second", longitude: -73.901 });
  const third = makePoint({ layerId: "third", longitude: -73.902 });
  const makeMultiPoint = (layerId: string) => {
    return makeHit({
      layerId,
      geometry: {
        type: "MultiPoint",
        coordinates: [
          [-73.9, 40.7],
          [-73.91, 40.7],
        ],
      },
    });
  };
  const multi = makeMultiPoint("multi");
  const bubble = makeHit({
    layerId: "bubble",
    properties: {
      cluster: true,
      cluster_id: 42,
      point_count: 100,
      point_count_abbreviated: 100,
    },
  });
  const cell = makeHit({
    layerId: "cell",
    properties: { point_count: 5, point_count_abbreviated: "5" },
  });
  const singleRowCell = makeHit({
    layerId: "single-cell",
    properties: { point_count: 1, point_count_abbreviated: "1" },
  });
  const polygon = makeHit({
    layerId: "polygon",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    },
  });

  const clickOn = (
    hits: ReadonlyArray<ReturnType<typeof makeHit>>,
  ): {
    onFeatureClick: ReturnType<typeof vi.fn>;
    onClusterClick: ReturnType<typeof vi.fn>;
  } => {
    const onFeatureClick = vi.fn();
    const onClusterClick = vi.fn();
    mapLibreMapMock.getLayer.mockReturnValue({ id: "any" });
    mapLibreMapMock.queryRenderedFeatures.mockReturnValue(hits);
    attachMapWithLatestValues({
      basemapRef: { current: basemap },
      interactiveLayerIdsRef: { current: ["any"] },
      onFeatureClickRef: { current: onFeatureClick },
      onClusterClickRef: { current: onClusterClick },
      mapToolModeRef: { current: { type: "pan" } },
    });
    eventHandlers.click?.({ point: { x: 10, y: 12 } });
    return { onFeatureClick, onClusterClick };
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes lower individual points in render order in one call", () => {
    const { onFeatureClick, onClusterClick } = clickOn([
      top,
      bubble,
      cell,
      polygon,
      second,
      third,
    ]);

    expect(mapLibreMapMock.queryRenderedFeatures).toHaveBeenCalledOnce();
    expect(onFeatureClick).toHaveBeenCalledOnce();
    expect(onFeatureClick).toHaveBeenCalledWith(top, top.layer.id, [
      { feature: second, renderedLayerId: second.layer.id },
      { feature: third, renderedLayerId: third.layer.id },
    ]);
    expect(onClusterClick).not.toHaveBeenCalled();
    expect(mapLibreMapMock.easeTo).not.toHaveBeenCalled();
  });

  it.each([
    { properties: {}, isListed: true },
    { properties: { cluster_id: "DistrictA" }, isListed: true },
    { properties: { cluster_id: 7 }, isListed: true },
    { properties: { cluster_id: null }, isListed: true },
    { properties: { point_count: 5 }, isListed: true },
    { properties: { point_count: 1 }, isListed: true },
    { properties: { cluster_id: 7, point_count: 5 }, isListed: true },
    {
      properties: { point_count: 1, point_count_abbreviated: "1" },
      isListed: true,
    },
    {
      properties: {
        cluster: true,
        cluster_id: 20,
        point_count: 2,
        point_count_abbreviated: 2,
      },
      isListed: false,
    },
    {
      properties: {
        cluster: true,
        cluster_id: 20,
        point_count: 15_000,
        point_count_abbreviated: "15k",
      },
      isListed: false,
    },
    {
      properties: { point_count: 5, point_count_abbreviated: "5" },
      isListed: false,
    },
  ])(
    "lists a lower point with $properties: $isListed",
    ({ properties, isListed }) => {
      const lower = makeHit({ layerId: "lower", properties });

      const { onFeatureClick } = clickOn([top, lower]);

      expect(onFeatureClick.mock.calls[0]?.[2] ?? []).toEqual(
        isListed ? [{ feature: lower, renderedLayerId: "lower" }] : [],
      );
    },
  );

  it.each([
    { order: "a MultiPoint under a Point", hits: [top, multi] },
    { order: "a Point under a MultiPoint", hits: [multi, top] },
    { order: "a MultiPoint between two Points", hits: [top, multi, second] },
  ])("passes one row per feature for $order", ({ hits }) => {
    const [first, ...rest] = hits;

    const { onFeatureClick } = clickOn(hits);

    expect(onFeatureClick).toHaveBeenCalledWith(
      first,
      first!.layer.id,
      rest.map((feature) => {
        return { feature, renderedLayerId: feature.layer.id };
      }),
    );
  });

  it("keeps a single MultiPoint click direct", () => {
    const { onFeatureClick } = clickOn([multi]);

    expect(onFeatureClick).toHaveBeenCalledWith(multi, multi.layer.id);
  });

  it("leaves clusters above plain points on the cluster path", () => {
    const { onFeatureClick, onClusterClick } = clickOn([bubble, top, second]);

    expect(onClusterClick).toHaveBeenCalledOnce();
    expect(onFeatureClick).not.toHaveBeenCalled();
  });

  it("zooms two levels for an aggregate cell above plain points", () => {
    const { onFeatureClick, onClusterClick } = clickOn([cell, top, second]);

    expect(mapLibreMapMock.easeTo).toHaveBeenCalledWith({
      center: [-73.9, 40.7],
      zoom: 10,
    });
    expect(onFeatureClick).not.toHaveBeenCalled();
    expect(onClusterClick).not.toHaveBeenCalled();
  });

  it("keeps a shape click direct when points lie underneath", () => {
    const { onFeatureClick } = clickOn([polygon, top, second]);

    expect(onFeatureClick).toHaveBeenCalledWith(polygon, polygon.layer.id);
  });

  it("keeps a lone single-row cell click direct", () => {
    const { onFeatureClick } = clickOn([singleRowCell]);

    expect(onFeatureClick).toHaveBeenCalledWith(
      singleRowCell,
      singleRowCell.layer.id,
    );
  });

  it("does nothing on an empty result", () => {
    const { onFeatureClick, onClusterClick } = clickOn([]);

    expect(onFeatureClick).not.toHaveBeenCalled();
    expect(onClusterClick).not.toHaveBeenCalled();
  });
});
