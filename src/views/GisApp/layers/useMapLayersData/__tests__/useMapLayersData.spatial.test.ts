// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { renderHook, waitFor } from "@/test-utils";
import { SensitivityViolationError } from "@/views/GisApp/layers/SensitivityViolationError";
import {
  createPolygonFilterLayer,
  createSpatialEnvelopeResult,
  mockPointLayerQueries,
} from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  createQueryableLayer,
  createSpatialLayer,
  EMPTY_MAP_OVERLAY,
  wrapperForHook,
} from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Workspace } from "$/models/Workspace/Workspace";

const {
  ensureSpatialMock,
  runStructuredQueryWithMetadataMock,
  runSpatialQueryMock,
  spatialAvailability,
} = vi.hoisted(() => {
  return {
    ensureSpatialMock: vi.fn(),
    runStructuredQueryWithMetadataMock: vi.fn(),
    runSpatialQueryMock: vi.fn(),
    spatialAvailability: { value: "available" },
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      ensureSpatial: ensureSpatialMock,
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
    return {
      runStructuredQueryWithMetadata: runStructuredQueryWithMetadataMock,
    };
  },
);

const { useMapLayersData } =
  await import("@/views/GisApp/layers/useMapLayersData/useMapLayersData");

describe("useMapLayersData spatial queries", () => {
  const workspaceId = uuid<Workspace.Id>();

  beforeEach(() => {
    ensureSpatialMock.mockReset();
    runStructuredQueryWithMetadataMock.mockReset();
    runSpatialQueryMock.mockReset();
    spatialAvailability.value = "available";
  });

  it("waits for Spatial capability before running a geometry layer", () => {
    spatialAvailability.value = "loading";
    const layer = createSpatialLayer();

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );

    expect(runSpatialQueryMock).not.toHaveBeenCalled();
    expect(ensureSpatialMock).not.toHaveBeenCalled();
    expect(result.current.get(layer.id)?.isLoading).toBe(true);
  });

  it("reports unavailable Spatial without executing QETL", () => {
    spatialAvailability.value = "unavailable";
    const layer = createSpatialLayer();

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );

    expect(runSpatialQueryMock).not.toHaveBeenCalled();
    expect(result.current.get(layer.id)?.error?.message).toMatch(/spatial/i);
  });

  it("runs available geometry layers as raw SQL and parses the envelope", async () => {
    const layer = createSpatialLayer();
    const featureCollection = { type: "FeatureCollection", features: [] };
    const diagnostics = {
      sourceCount: 0,
      parsedCount: 0,
      invalidCount: 0,
      observedFamilies: [],
      hasMixedFamilies: false,
    };
    runSpatialQueryMock.mockResolvedValue({
      id: uuid<QueryResult.Id>(),
      columns: [],
      numRows: 1,
      data: [
        {
          __avandar_feature_collection: featureCollection,
          __avandar_diagnostics: diagnostics,
        },
      ],
    });

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      expect(result.current.get(layer.id)?.data).toEqual({
        type: "spatial",
        featureCollection,
        diagnostics,
      });
    });
    expect(runSpatialQueryMock).toHaveBeenCalledWith({
      rawSql: expect.stringContaining("ST_GeomFromText"),
      signal: expect.any(AbortSignal),
      workspaceId,
    });
    expect(runStructuredQueryWithMetadataMock).not.toHaveBeenCalled();
  });

  it("never returns the exact positions of a jitter-mode WKT point layer", async () => {
    const layer: MapLayer.Standard = {
      ...createSpatialLayer(),
      sensitivity: { mode: "jitter", radiusMeters: 500 },
    };
    const exactPosition = [15.2663, -4.4419];
    runSpatialQueryMock.mockResolvedValue(
      createSpatialEnvelopeResult([
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: exactPosition },
          properties: {},
        },
      ]),
    );

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      expect(result.current.get(layer.id)?.data?.type).toBe("spatial");
    });
    const data = result.current.get(layer.id)?.data;
    const geometry =
      data?.type === "spatial"
        ? data.featureCollection.features[0]?.geometry
        : undefined;
    expect(geometry?.type).toBe("Point");
    expect(geometry?.type === "Point" && geometry.coordinates).not.toEqual(
      exactPosition,
    );
  });

  it("fails a jitter-mode WKT polygon layer with a sensitivity violation", async () => {
    const spatialLayer = createSpatialLayer();
    if (spatialLayer.geoBinding?.type !== "geometryColumn") {
      throw new Error("Expected a geometry-column layer");
    }
    const layer: MapLayer.Standard = {
      ...spatialLayer,
      geoBinding: { ...spatialLayer.geoBinding, family: "polygon" },
      sensitivity: { mode: "jitter", radiusMeters: 500 },
    };
    runSpatialQueryMock.mockResolvedValue(createSpatialEnvelopeResult([]));

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      expect(result.current.get(layer.id)?.error).toBeInstanceOf(
        SensitivityViolationError,
      );
    });
    expect(result.current.get(layer.id)?.data).toBeUndefined();
  });

  it("draws a geometry layer's features only inside its spatial filter layer", async () => {
    const filterLayer = createPolygonFilterLayer();
    const schools = {
      ...createSpatialLayer(),
      spatialFilter: { layerId: filterLayer.id },
    };
    runSpatialQueryMock.mockResolvedValue(createSpatialEnvelopeResult([]));

    renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [filterLayer, schools],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      expect(
        runSpatialQueryMock.mock.calls.some(([params]) => {
          return (params as { rawSql: string }).rawSql.includes(
            "kept_features AS (",
          );
        }),
      ).toBe(true);
    });
  });

  it("still displaces a jitter-mode point layer drawn through a spatial filter", async () => {
    const filterLayer = createPolygonFilterLayer();
    const layer: MapLayer.T = {
      ...createSpatialLayer(),
      sensitivity: { mode: "jitter", radiusMeters: 500 },
      spatialFilter: { layerId: filterLayer.id },
    };
    const exactPosition = [15.2663, -4.4419];
    runSpatialQueryMock.mockResolvedValue(
      createSpatialEnvelopeResult([
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: exactPosition },
          properties: {},
        },
      ]),
    );

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [filterLayer, layer],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      expect(result.current.get(layer.id)?.data?.type).toBe("spatial");
    });
    expect(
      runSpatialQueryMock.mock.calls.some(([params]) => {
        return (params as { rawSql: string }).rawSql.includes(
          "kept_features AS (",
        );
      }),
    ).toBe(true);
    const data = result.current.get(layer.id)?.data;
    const geometry =
      data?.type === "spatial"
        ? data.featureCollection.features[0]?.geometry
        : undefined;
    expect(geometry?.type).toBe("Point");
    expect(geometry?.type === "Point" && geometry.coordinates).not.toEqual(
      exactPosition,
    );
  });

  it("draws a latitude and longitude layer's points only inside its spatial filter layer", async () => {
    const filterLayer = createPolygonFilterLayer();
    const schools = {
      ...createQueryableLayer(),
      spatialFilter: { layerId: filterLayer.id },
    };
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 3,
    });

    renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [filterLayer, schools],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      expect(
        getDataSql().some((sql) => {
          return sql.includes(
            "AS overlay_source WHERE EXISTS (SELECT 1 FROM filter_geoms",
          );
        }),
      ).toBe(true);
    });
  });
});
