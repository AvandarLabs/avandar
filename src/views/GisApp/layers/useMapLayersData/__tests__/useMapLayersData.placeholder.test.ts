// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { renderHook, waitFor } from "@/test-utils";
import { getQueryLayersFromMapLayers } from "@/views/GisApp/layers/getQueryLayersFromMapLayers/getQueryLayersFromMapLayers";
import {
  createPopupAllPointLayer,
  createSpatialEnvelopeResult,
  getSpatialFeatures,
  mockPointLayerQueries,
  neverSettles,
} from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  createGridBinLayer,
  createQueryableLayer,
  createSpatialLayer,
  EMPTY_MAP_OVERLAY,
  wrapperForHook,
} from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const { runSpatialQueryMock, spatialAvailability } = vi.hoisted(() => {
  return {
    runSpatialQueryMock: vi.fn(),
    spatialAvailability: { value: "available" },
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      ensureSpatial: vi.fn(),
      getSpatialAvailability: () => {
        return spatialAvailability.value;
      },
      subscribeSpatialAvailability: () => {
        return () => {
          return undefined;
        };
      },
    },
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runSpatialQueryMock } };
});

vi.mock("@/clients/qetl/PublicQetlClient/PublicQetlClient", () => {
  return { PublicQetlClient: { runQuery: vi.fn() } };
});

vi.mock(
  "@/views/DataExplorerApp/makeExecutableQueryFromManualQuery/makeExecutableQueryFromManualQuery",
  () => {
    return { makeExecutableQueryFromManualQuery: vi.fn() };
  },
);

vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: vi.fn() };
  },
);

const { useMapLayersData } =
  await import("@/views/GisApp/layers/useMapLayersData/useMapLayersData");

describe("useMapLayersData with query-time widened layers", () => {
  const workspaceId = uuid<Workspace.Id>();

  beforeEach(() => {
    runSpatialQueryMock.mockReset();
    spatialAvailability.value = "available";
  });

  it("runs a popup-all layer's query once across re-renders with new layer objects", async () => {
    const savedLayer = createPopupAllPointLayer();
    runSpatialQueryMock.mockResolvedValue(createSpatialEnvelopeResult([]));
    const { result, rerender } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: getQueryLayersFromMapLayers([structuredClone(savedLayer)]),
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );
    await waitFor(() => {
      expect(result.current.get(savedLayer.id)?.data?.type).toBe("spatial");
    });
    Array.from({ length: 5 }).forEach(() => {
      rerender();
    });

    await waitFor(() => {
      expect(result.current.get(savedLayer.id)?.isLoading).toBe(false);
    });
    expect(runSpatialQueryMock).toHaveBeenCalledTimes(1);
    expect(runSpatialQueryMock.mock.calls[0]![0].rawSql).toContain("loc_name");
  });
});

describe("useMapLayersData while a layer's next query loads", () => {
  const workspaceId = uuid<Workspace.Id>();
  const firstFeatures: GeoJSON.Feature[] = [
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [10, 10] },
      properties: {},
    },
  ];

  beforeEach(() => {
    runSpatialQueryMock.mockReset();
    spatialAvailability.value = "available";
  });

  /** Renders one layer at a zoom, both of which a rerender may change. */
  const renderLayer = (initialProps: { layer: MapLayer.T; zoom: number }) => {
    return renderHook(
      ({ layer, zoom }: { layer: MapLayer.T; zoom: number }) => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          zoom,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook, initialProps },
    );
  };

  it("clears previous spatial features when the reader grants a new snapshot", async () => {
    const layer = createSpatialLayer();
    const snapshot = {
      grantId: uuid(),
      revocation: new AbortController(),
      workspaceId,
      userId: uuid<User.Id>(),
      datasetsById: new Map(),
      definitionsById: new Map(),
    };
    runSpatialQueryMock.mockResolvedValueOnce(
      createSpatialEnvelopeResult(firstFeatures),
    );
    runSpatialQueryMock.mockReturnValueOnce(neverSettles());
    const { result, rerender } = renderHook(
      (grantId: string) => {
        return useMapLayersData({
          layers: [layer],
          jitterSalt: "test-map-salt",
          workspaceId,
          virtualDatasetSnapshot: { ...snapshot, grantId },
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook, initialProps: snapshot.grantId },
    );
    await waitFor(() => {
      expect(getSpatialFeatures(result.current.get(layer.id))).toEqual(
        firstFeatures,
      );
    });
    const grantId = uuid();
    rerender(grantId);
    expect(result.current.get(layer.id)?.data).toBeUndefined();
    expect(runSpatialQueryMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        virtualDatasetSnapshot: { ...snapshot, grantId },
      }),
    );
  });

  it("keeps a spatial layer's previous features while its next zoom band loads", async () => {
    const layer = createSpatialLayer();
    runSpatialQueryMock.mockResolvedValueOnce(
      createSpatialEnvelopeResult(firstFeatures),
    );
    runSpatialQueryMock.mockReturnValueOnce(neverSettles());
    const { result, rerender } = renderLayer({ layer, zoom: 8 });
    await waitFor(() => {
      expect(result.current.get(layer.id)?.data?.type).toBe("spatial");
    });

    rerender({ layer, zoom: 14 });

    await waitFor(() => {
      expect(runSpatialQueryMock).toHaveBeenCalledTimes(2);
    });
    const layerState = result.current.get(layer.id);
    expect(getSpatialFeatures(layerState)).toEqual(firstFeatures);
    expect(layerState?.isLoading).toBe(false);
    expect(layerState?.isRefreshing).toBe(true);
  });

  it("keeps a latitude and longitude layer's previous points while its next zoom band loads", async () => {
    const layer = createQueryableLayer();
    mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 3,
      dataRows: [{ cases: 1 }],
    });
    const { result, rerender } = renderLayer({ layer, zoom: 8 });
    await waitFor(() => {
      expect(result.current.get(layer.id)?.data?.type).toBe("rows");
    });
    const firstBandCallCount = runSpatialQueryMock.mock.calls.length;
    runSpatialQueryMock.mockImplementation(neverSettles);

    rerender({ layer, zoom: 14 });

    await waitFor(() => {
      expect(runSpatialQueryMock.mock.calls.length).toBeGreaterThan(
        firstBandCallCount,
      );
    });
    const layerState = result.current.get(layer.id);
    expect(
      layerState?.data?.type === "rows"
        ? layerState.data.queryResult.data
        : undefined,
    ).toEqual([{ cases: 1 }]);
    expect(layerState?.isLoading).toBe(false);
    expect(layerState?.isRefreshing).toBe(true);
  });

  it("drops a layer's previous points once a change leaves it unable to query", async () => {
    const layer = createQueryableLayer();
    mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 3,
      dataRows: [{ cases: 1 }],
    });
    const { result, rerender } = renderLayer({ layer, zoom: 8 });
    await waitFor(() => {
      expect(result.current.get(layer.id)?.data?.type).toBe("rows");
    });
    if (layer.geoBinding?.type !== "latLngColumns") {
      throw new Error("The queryable fixture binds latitude and longitude");
    }
    const clearedLatitudeLayer: MapLayer.T = {
      ...layer,
      geoBinding: { ...layer.geoBinding, latitude: undefined },
    };

    rerender({ layer: clearedLatitudeLayer, zoom: 8 });

    expect(result.current.get(layer.id)?.data).toBeUndefined();
    expect(result.current.get(layer.id)?.isRefreshing).toBe(false);
  });

  it("drops a spatial layer's previous features once Spatial becomes unavailable", async () => {
    const layer = createSpatialLayer();
    runSpatialQueryMock.mockResolvedValueOnce(
      createSpatialEnvelopeResult(firstFeatures),
    );
    const { result, rerender } = renderLayer({ layer, zoom: 8 });
    await waitFor(() => {
      expect(result.current.get(layer.id)?.data?.type).toBe("spatial");
    });
    // Availability sits inside the key's spatial context, so the layer's
    // view-free key hash still matches its last data after this change.
    spatialAvailability.value = "unavailable";

    rerender({ layer, zoom: 8 });

    expect(result.current.get(layer.id)?.data).toBeUndefined();
  });

  it("does not draw a layer's previous features while its new filters load", async () => {
    const layer = createSpatialLayer();
    const geometryColumn = layer.source.queryColumns[0]!;
    runSpatialQueryMock.mockResolvedValueOnce(
      createSpatialEnvelopeResult(firstFeatures),
    );
    runSpatialQueryMock.mockReturnValueOnce(neverSettles());
    const { result, rerender } = renderLayer({ layer, zoom: 8 });
    await waitFor(() => {
      expect(result.current.get(layer.id)?.data?.type).toBe("spatial");
    });
    const filteredLayer: MapLayer.T = {
      ...layer,
      source: {
        ...layer.source,
        sourceColumns: [geometryColumn],
        filters: {
          type: "group",
          combinator: "AND",
          rules: [
            {
              type: "rule",
              columnId: geometryColumn.id,
              columnDataType: "double",
              operator: ">",
              value: 0,
            },
          ],
        },
      },
    };

    rerender({ layer: filteredLayer, zoom: 8 });

    await waitFor(() => {
      expect(runSpatialQueryMock).toHaveBeenCalledTimes(2);
    });
    expect(result.current.get(layer.id)?.data).toBeUndefined();
    expect(result.current.get(layer.id)?.isLoading).toBe(true);
  });

  it("does not draw a layer's exact features while its aggregate-only query loads", async () => {
    const spatialLayer = createSpatialLayer();
    const layer = createGridBinLayer(spatialLayer, {
      type: "geometryColumn",
      column: spatialLayer.source.queryColumns[0]!.id,
      encoding: "wkt",
      family: "point",
      simplification: undefined,
      sourceCrs: undefined,
    });
    const exactCell: GeoJSON.Feature = {
      type: "Feature",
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
      properties: {},
    };
    runSpatialQueryMock.mockResolvedValueOnce(
      createSpatialEnvelopeResult([exactCell]),
    );
    runSpatialQueryMock.mockReturnValueOnce(neverSettles());
    const { result, rerender } = renderLayer({ layer, zoom: 8 });
    await waitFor(() => {
      expect(result.current.get(layer.id)?.data?.type).toBe("spatial");
    });
    const aggregateOnlyLayer = MapLayer.withSensitivity(layer, {
      mode: "aggregateOnly",
      minCellCount: 5,
      minGeoLevel: "hex",
    });

    rerender({ layer: aggregateOnlyLayer, zoom: 8 });

    await waitFor(() => {
      expect(runSpatialQueryMock).toHaveBeenCalledTimes(2);
    });
    expect(result.current.get(layer.id)?.data).toBeUndefined();
    expect(result.current.get(layer.id)?.isLoading).toBe(true);
  });
});
