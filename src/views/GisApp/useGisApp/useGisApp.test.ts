// @vitest-environment happy-dom
/**
 * useGisApp opens the layer panel's settings when an annotation is created
 * or selected.
 */
import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { PLACES_COLUMNS } from "@/clients/places/places.constants";
import { act, renderHook, TestProviders } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { CLUSTER_AUTO_THRESHOLD } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer.constants";
import { createPlacesLayer } from "@/views/GisApp/places/createPlacesLayer/createPlacesLayer";
import { makeTextAnnotationFeature } from "@/views/GisApp/tools/makeAnnotationFeatureHelpers";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { PointHit } from "@/views/GisApp/MapCanvas/useLatestMapValues";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

const {
  expandPanelMock,
  mapCanvasState,
  placesState,
  saveMapConfigMock,
  useMapLayersDataMock,
} = vi.hoisted(() => {
  return {
    expandPanelMock: vi.fn(),
    saveMapConfigMock: vi.fn(),
    useMapLayersDataMock: vi.fn(() => {
      return new Map();
    }),
    placesState: {
      placesDatasetIds: new Set<string>(),
      datasetColumns: [] as unknown[],
    },
    mapCanvasState: {
      interactiveLayerIds: [] as readonly string[],
      lastCreatedAnnotationId: undefined as
        | AvaMapConfig.AnnotationFeatureId
        | undefined,
    },
  };
});

vi.mock("@/views/GisApp/shell/ChromePanelState/ChromePanelState", () => {
  return {
    ChromePanelState: {
      fromCanvasWidth: () => {
        return { layers: false, inspector: true, legend: false };
      },
      useChromePanelState: () => {
        return {
          panelState: { layers: false, inspector: true, legend: false },
          togglePanel: vi.fn(),
          expandPanel: expandPanelMock,
        };
      },
    },
  };
});

vi.mock("@/views/GisApp/MapCanvas/useMapCanvas", () => {
  return {
    useMapCanvas: (options: { interactiveLayerIds: readonly string[] }) => {
      mapCanvasState.interactiveLayerIds = options.interactiveLayerIds;
      return {
        containerRef: { current: null },
        mapInstance: { mapRef: { current: null } },
        invalidRingStatus: undefined,
        measureVertices: [],
        lastCreatedAnnotationId: mapCanvasState.lastCreatedAnnotationId,
      };
    },
  };
});

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      saveMapConfig: saveMapConfigMock,
      QueryKeys: {
        getAll: () => {
          return ["AvaMap", "getAll"];
        },
      },
    },
  };
});

vi.mock("@/config/AvaQueryClient", () => {
  return {
    AvaQueryClient: { invalidateQueries: vi.fn() },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [[]];
      },
    },
  };
});

vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      useGetAll: () => {
        return [undefined, false, { isSuccess: false }];
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        return [placesState.datasetColumns, false, { isSuccess: true }];
      },
    },
  };
});

vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetIds: () => {
        return placesState.placesDatasetIds;
      },
    },
  };
});

vi.mock("@/views/GisApp/layers/useMapLayersData/useMapLayersData", () => {
  return {
    useMapLayersData: useMapLayersDataMock,
  };
});

const { useGisApp } = await import("@/views/GisApp/useGisApp/useGisApp");

const PLACES_WORKSPACE_ID = uuid<Workspace.Id>();
const PLACES_NOW = "2026-11-09T00:00:00.000Z";

beforeEach(() => {
  useMapLayersDataMock.mockImplementation(() => {
    return new Map();
  });
});

/** A places dataset, its columns, and the map config showing it as a layer. */
function _createPlacesFixture(): {
  datasetId: Dataset.Id;
  datasetColumns: DatasetColumn.T[];
  mapConfig: AvaMapConfig.T;
} {
  const dataset: Dataset.T = Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    createdAt: PLACES_NOW,
    updatedAt: PLACES_NOW,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: "Exposure sites",
    sourceType: "virtual",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    workspaceId: PLACES_WORKSPACE_ID,
  });
  const datasetColumns = PLACES_COLUMNS.map((column, columnIdx) => {
    return Model.make("DatasetColumn", {
      id: uuid<DatasetColumn.Id>(),
      datasetId: dataset.id,
      workspaceId: PLACES_WORKSPACE_ID,
      createdAt: PLACES_NOW,
      updatedAt: PLACES_NOW,
      name: column.name,
      originalName: column.name,
      originalDataType: column.duckDbType,
      dataType: column.dataType,
      detectedDataType: column.duckDbType,
      description: undefined,
      columnIdx,
    });
  });
  const placesLayer = createPlacesLayer({ dataset, datasetColumns });
  return {
    datasetId: dataset.id,
    datasetColumns,
    mapConfig: { ...AvaMapConfig.makeEmpty(), layers: [placesLayer] },
  };
}

function _getQueryColumnNames(layers: readonly MapLayer.T[]): string[] {
  return layers.flatMap((layer) => {
    return layer.source.queryColumns.map(QueryColumn.getDerivedColumnName);
  });
}

function _createAvaMap(
  config: AvaMapConfig.T = AvaMapConfig.makeEmpty(),
): AvaMap.T {
  return Model.make("AvaMap", {
    id: uuid<AvaMap.Id>(),
    workspaceId: PLACES_WORKSPACE_ID,
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    createdAt: "2026-08-14T00:00:00.000Z",
    updatedAt: "2026-08-14T00:00:00.000Z",
    name: "Untitled map",
    description: undefined,
    isPublic: false,
    isRestricted: false,
    slug: undefined,
    config,
  });
}

describe("useGisApp annotation inspector", () => {
  beforeEach(() => {
    placesState.placesDatasetIds = new Set();
    placesState.datasetColumns = [];
    expandPanelMock.mockReset();
    mapCanvasState.lastCreatedAnnotationId = undefined;
  });

  it("opens layer settings when a new annotation is created", () => {
    const feature = makeTextAnnotationFeature([10, 10], "Goma");
    const { result, rerender } = renderHook(
      () => {
        return useGisApp(_createAvaMap(), "map-salt");
      },
      { wrapper: TestProviders },
    );

    expect(expandPanelMock).not.toHaveBeenCalled();
    expect(result.current.layerPanelPage).toBe("list");

    mapCanvasState.lastCreatedAnnotationId = feature.id;
    rerender();

    expect(expandPanelMock).toHaveBeenCalledWith("layers");
    expect(result.current.layerPanelPage).toBe("settings");
  });

  it("opens layer settings when an annotation feature is clicked on the map", () => {
    const feature = makeTextAnnotationFeature([10, 10], "Goma");
    const { result } = renderHook(
      () => {
        return useGisApp(_createAvaMap(), "map-salt");
      },
      { wrapper: TestProviders },
    );

    act(() => {
      result.current.onMapFeatureClick(
        {
          type: "Feature",
          properties: { id: feature.id },
          geometry: {
            type: "Point",
            coordinates: [10, 10],
          },
        },
        MapLayerIds.annotationSymbolLayer,
      );
    });

    expect(expandPanelMock).toHaveBeenCalledWith("layers");
    expect(result.current.layerPanelPage).toBe("settings");
    expect(result.current.selectedAnnotationFeatureId).toBe(feature.id);
    expect(result.current.isAnnotationRowSelected).toBe(true);
  });
});

describe("useGisApp places layers", () => {
  beforeEach(() => {
    saveMapConfigMock.mockReset();
    useMapLayersDataMock.mockClear();
  });

  it("loads place_id for a places layer but never saves it into the map", async () => {
    const fixture = _createPlacesFixture();
    placesState.placesDatasetIds = new Set([fixture.datasetId]);
    placesState.datasetColumns = fixture.datasetColumns;
    const { result } = renderHook(
      () => {
        return useGisApp(_createAvaMap(fixture.mapConfig), "map-salt");
      },
      { wrapper: TestProviders },
    );

    const [loadOptions] = (useMapLayersDataMock.mock.lastCall ?? []) as [
      { layers: readonly MapLayer.T[] }?,
    ];
    const loadedLayers = loadOptions?.layers;
    expect(_getQueryColumnNames(loadedLayers ?? [])).toContain("place_id");
    expect(_getQueryColumnNames(result.current.mapConfig.layers)).not.toContain(
      "place_id",
    );

    act(() => {
      result.current.updateConfig((current) => {
        return { ...current, view: { ...current.view, zoom: 9 } };
      });
    });
    await act(async () => {
      result.current.saveNow();
    });

    const savedConfig: AvaMapConfig.T | undefined =
      saveMapConfigMock.mock.lastCall?.[0]?.mapConfig;
    expect(savedConfig?.view.zoom).toBe(9);
    expect(_getQueryColumnNames(savedConfig?.layers ?? [])).not.toContain(
      "place_id",
    );
    expect(savedConfig?.layers[0]?.popup).toEqual(
      fixture.mapConfig.layers[0]?.popup,
    );
  });
});

describe("useGisApp canvas hit testing", () => {
  it("hit-tests the lone points of an auto-clustered Circle layer", () => {
    const layer: MapLayer.T = {
      ...MapLayer.makeEmpty("Cases"),
      geoBinding: {
        type: "latLng",
        latitudeColumnId: uuid(),
        longitudeColumnId: uuid(),
      },
    };
    const queryStates = new Map([
      [
        layer.id,
        {
          data: {
            type: "snapshot",
            aggregation: undefined,
            featureCollection: {
              type: "FeatureCollection",
              features: Array.from(
                { length: CLUSTER_AUTO_THRESHOLD + 1 },
                (_, id) => {
                  return {
                    type: "Feature",
                    id,
                    geometry: { type: "Point", coordinates: [0, 0] },
                    properties: {},
                  };
                },
              ),
            },
          },
          isLoading: false,
          isRefreshing: false,
          error: undefined,
          refetch: vi.fn(),
        },
      ],
    ]);
    useMapLayersDataMock.mockReturnValue(queryStates);
    const avaMap = _createAvaMap({
      ...AvaMapConfig.makeEmpty(),
      layers: [layer],
    });

    renderHook(
      () => {
        return useGisApp(avaMap, "map-salt");
      },
      { wrapper: TestProviders },
    );

    expect(mapCanvasState.interactiveLayerIds).toContain(
      MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id),
    );
  });
});

/** A point hit at one shared spot; rows differ only by owner and id. */
function _makeHit(
  options: Readonly<{ renderedLayerId: string; id: number | undefined }>,
): PointHit {
  return {
    renderedLayerId: options.renderedLayerId,
    feature: {
      type: "Feature",
      ...(options.id === undefined ? {} : { id: options.id }),
      properties: { name: "Goma" },
      geometry: { type: "Point", coordinates: [10, 10] },
    },
  };
}

/** Two point layers, saved in the opposite order to the one they are hit in. */
function _renderStackedLayers(
  symbology?: Extract<
    MapLayer.T["symbology"],
    { type: "proportionalSymbol" }
  >,
) {
  const emptyA = MapLayer.makeEmpty("A");
  const a: MapLayer.T = symbology ? { ...emptyA, symbology } : emptyA;
  const b = MapLayer.makeEmpty("B");
  const avaMap = _createAvaMap({
    ...AvaMapConfig.makeEmpty(),
    layers: [b, a],
  });
  const { result } = renderHook(
    () => {
      return useGisApp(avaMap, "map-salt");
    },
    { wrapper: TestProviders },
  );
  const hitA = (id?: number): PointHit => {
    return _makeHit({
      renderedLayerId: MapLayerIds.toLayerId(a.id),
      id,
    });
  };
  const hitB = (id?: number): PointHit => {
    return _makeHit({
      renderedLayerId: MapLayerIds.getUnclusteredLayerIdFromLayerId(b.id),
      id,
    });
  };
  const click = (first: PointHit, rest?: readonly PointHit[]): void => {
    act(() => {
      result.current.onMapFeatureClick(
        first.feature,
        first.renderedLayerId,
        rest,
      );
    });
  };
  const getGroupedIds = () => {
    return result.current.pointResults?.groups.map((group) => {
      return [
        group.layer.id,
        group.features.map((feature) => {
          return feature.id;
        }),
      ];
    });
  };
  const getPages = () => {
    return result.current.pointResults?.groups.map((group) => {
      return group.page;
    });
  };
  return { result, a, b, hitA, hitB, click, getGroupedIds, getPages };
}

function _makeRows(
  options: Readonly<{ count: number; hit: (id: number) => PointHit }>,
): PointHit[] {
  return Array.from({ length: options.count }, (_, id) => {
    return options.hit(id);
  });
}

/** Opens B's last row from page 2, with both groups moved to page 2. */
function _openLastRowOfB() {
  const stack = _renderStackedLayers();
  const rowsA = _makeRows({ count: 51, hit: stack.hitA });
  const rowsB = _makeRows({ count: 52, hit: stack.hitB });
  const [first, ...rest] = [...rowsA, ...rowsB];
  stack.click(first!, rest);
  act(() => {
    stack.result.current.pointResults?.onPageChange({
      layerId: stack.b.id,
      page: 2,
    });
  });
  const pagesAfterB = stack.getPages();
  act(() => {
    stack.result.current.pointResults?.onPageChange({
      layerId: stack.a.id,
      page: 2,
    });
  });
  act(() => {
    stack.result.current.pointResults?.onView({
      layerId: stack.b.id,
      feature: rowsB[51]!.feature,
    });
  });
  return {
    ...stack,
    pagesAfterB,
    clickAgain: () => {
      stack.click(first!, rest);
    },
  };
}

const CLUSTER = {
  sourceId: "ava-map-source-cluster",
  clusterId: 7,
  pointCount: 6,
  coordinates: [10, 10] as [number, number],
};

describe("useGisApp stacked point clicks", () => {
  it("keeps equal rows and anonymous points but collapses copies within an owner", () => {
    const { result, a, b, hitA, hitB, click, getGroupedIds } =
      _renderStackedLayers();
    const annotationHit = _makeHit({
      renderedLayerId: MapLayerIds.annotationSymbolLayer,
      id: 5,
    });
    const unknownHit = _makeHit({ renderedLayerId: "unknown", id: 6 });

    click(hitA(0), [
      hitB(0),
      hitA(0),
      hitA(1),
      hitA(),
      hitA(),
      hitB(2),
      annotationHit,
      unknownHit,
    ]);

    expect(getGroupedIds()).toEqual([
      [a.id, [0, 1, undefined, undefined]],
      [b.id, [0, 2]],
    ]);
    expect(result.current.selectedLayerId).toBe(a.id);
    expect(result.current.selectedFeature).toBeUndefined();
    expect(result.current.selectedCluster).toBeUndefined();
    expect(result.current.isInspectorOpen).toBe(true);
  });

  it("groups overlapping proportional symbols with the other layer's points", () => {
    const { a, b, hitA, hitB, click, getGroupedIds } = _renderStackedLayers({
      type: "proportionalSymbol",
      value: uuid(),
      minRadius: 4,
      maxRadius: 24,
      scale: "sqrt",
      color: { type: "single", color: "#ef4444" },
      stroke: { width: 1, color: "#ffffff" },
    });

    click(hitA(0), [hitA(1), hitB(0)]);

    expect(getGroupedIds()).toEqual([
      [a.id, [0, 1]],
      [b.id, [0]],
    ]);
  });

  it("opens one unclustered row directly even with a duplicate render copy", () => {
    const { result, b, hitB, click } = _renderStackedLayers();

    click(hitB(0), [hitB(0)]);

    expect(result.current.selectedFeature?.id).toBe(0);
    expect(result.current.selectedLayerId).toBe(b.id);
    expect(result.current.pointResults).toBeUndefined();
  });

  it("opens annotation settings without grouped results over a data point", () => {
    const { result, hitA, click } = _renderStackedLayers();
    const feature = makeTextAnnotationFeature([10, 10], "Goma");

    click(
      {
        renderedLayerId: MapLayerIds.annotationSymbolLayer,
        feature: {
          type: "Feature",
          properties: { id: feature.id },
          geometry: { type: "Point", coordinates: [10, 10] },
        },
      },
      [hitA(0)],
    );

    expect(result.current.selectedAnnotationFeatureId).toBe(feature.id);
    expect(result.current.pointResults).toBeUndefined();
    expect(result.current.isInspectorOpen).toBe(false);
  });

  it("keeps each page through details and Back", () => {
    const { result, b, pagesAfterB, getPages } = _openLastRowOfB();

    expect(pagesAfterB).toEqual([1, 2]);
    expect(result.current.pointDetailLayer?.id).toBe(b.id);
    expect(result.current.selectedFeature?.id).toBe(51);
    act(() => {
      result.current.onBackToTable();
    });
    expect(result.current.selectedFeature).toBeUndefined();
    expect(result.current.pointDetailLayer).toBeUndefined();
    expect(getPages()).toEqual([2, 2]);
  });

  it("starts a replacement click on page one", () => {
    const { result, clickAgain, getPages } = _openLastRowOfB();

    clickAgain();

    expect(getPages()).toEqual([1, 1]);
    expect(result.current.selectedFeature).toBeUndefined();
  });

  it("replaces points with a cluster, then clears the cluster on another stack", () => {
    const { result, a, hitA, hitB, click } = _renderStackedLayers();
    const cluster = { ...CLUSTER, layerId: MapLayerIds.toLayerId(a.id) };
    click(hitA(0), [hitB(0)]);

    act(() => {
      result.current.onMapClusterClick(cluster);
    });

    expect(result.current.pointResults).toBeUndefined();
    expect(result.current.selectedCluster).toEqual(cluster);

    click(hitA(0), [hitB(0)]);

    expect(result.current.selectedCluster).toBeUndefined();
    expect(result.current.pointResults?.groups).toHaveLength(2);
  });

  it("replaces grouped results with a direct click", () => {
    const { result, hitA, hitB, click } = _renderStackedLayers();
    click(hitA(0), [hitB(0)]);

    click(hitA(1));

    expect(result.current.pointResults).toBeUndefined();
    expect(result.current.selectedFeature?.id).toBe(1);
  });

  it("discards results on Close", () => {
    const { result } = _openLastRowOfB();

    act(() => {
      result.current.closeInspector();
    });

    expect(result.current.isInspectorOpen).toBe(false);
    expect(result.current.pointResults).toBeUndefined();
    expect(result.current.selectedFeature).toBeUndefined();
  });

  it("discards results for good when an owner layer is removed", () => {
    const { result, b } = _openLastRowOfB();
    const layersBefore = result.current.mapConfig.layers;

    act(() => {
      result.current.updateConfig((current) => {
        return {
          ...current,
          layers: current.layers.filter((layer) => {
            return layer.id !== b.id;
          }),
        };
      });
    });

    expect(result.current.isInspectorOpen).toBe(false);
    expect(result.current.pointResults).toBeUndefined();
    expect(result.current.selectedFeature).toBeUndefined();

    act(() => {
      result.current.updateConfig((current) => {
        return { ...current, layers: layersBefore };
      });
    });

    expect(result.current.isInspectorOpen).toBe(false);
  });
});
