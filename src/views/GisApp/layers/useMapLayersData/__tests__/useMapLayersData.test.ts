// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { renderHook, waitFor } from "@/test-utils";
import { mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  createQueryableLayer,
  EMPTY_MAP_OVERLAY,
  wrapperForHook,
} from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

const {
  ensureSpatialMock,
  runStructuredQueryWithMetadataMock,
  runSpatialQueryMock,
  makeExecutableQueryFromManualQueryMock,
  spatialAvailability,
} = vi.hoisted(() => {
  return {
    ensureSpatialMock: vi.fn(),
    runStructuredQueryWithMetadataMock: vi.fn(),
    runSpatialQueryMock: vi.fn(),
    makeExecutableQueryFromManualQueryMock: vi.fn(),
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

// Only consulted by `runStructuredQueryWithMetadata` when `rawSql` is
// undefined. A separate test loads the real implementation to prove a
// resolvable lat/lng layer never reaches it.
vi.mock(
  "@/views/DataExplorerApp/makeExecutableQueryFromManualQuery/makeExecutableQueryFromManualQuery",
  () => {
    return {
      makeExecutableQueryFromManualQuery:
        makeExecutableQueryFromManualQueryMock,
    };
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
const { runStructuredQueryWithMetadata: realRunStructuredQueryWithMetadata } =
  await vi.importActual<
    typeof import("@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata")
  >(
    "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  );

describe("useMapLayersData", () => {
  const workspaceId = uuid<Workspace.Id>();

  beforeEach(() => {
    // Only ever asserted as never called: this hook reads the capability and
    // `GisApp` is what asks for the extension. The spy is what makes that
    // contract testable, so a re-added request here fails instead of passing.
    ensureSpatialMock.mockReset();
    runStructuredQueryWithMetadataMock.mockReset();
    runSpatialQueryMock.mockReset();
    makeExecutableQueryFromManualQueryMock.mockReset();
    spatialAvailability.value = "available";
  });

  it("returns a small layer's own rows without aggregating them", async () => {
    const layer = createQueryableLayer();
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 12,
      dataRows: [{ cases: 1 }],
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
      expect(result.current.get(layer.id)?.data?.type).toBe("rows");
    });

    const data = result.current.get(layer.id)?.data;
    expect(data?.type === "rows" && data.aggregation).toBeUndefined();
    expect(data?.type === "rows" && data.queryResult.data).toEqual([
      { cases: 1 },
    ]);
    expect(getDataSql()).toEqual([structuredQueryToSql(layer.source)]);
  });

  it("aggregates a layer too large to convert row by row", async () => {
    const layer = createQueryableLayer();
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 3_800_000,
      cellCount: 3_228,
      dataRows: [{ lat: 1, lon: 2, point_count: 1_200 }],
    });

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
          zoom: 6,
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      const data = result.current.get(layer.id)?.data;
      expect(
        data?.type === "rows" ? data.aggregation : undefined,
      ).toBeDefined();
    });

    const data = result.current.get(layer.id)?.data;
    expect(data?.type === "rows" && data.aggregation?.aggregatedRowCount).toBe(
      3_800_000,
    );
    expect(getDataSql()[0]).toContain("GROUP BY");
    expect(getDataSql()[0]).not.toBe(structuredQueryToSql(layer.source));
  });

  it("reports rows a map cannot place even when it aggregated the rest", async () => {
    const layer = createQueryableLayer();
    mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 3_800_000,
      sourceRowCount: 3_800_500,
      dropNullCoordinateCount: 500,
      cellCount: 100,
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
      const data = result.current.get(layer.id)?.data;
      expect(data?.type === "rows" ? data.audit : undefined).toBeDefined();
    });

    const data = result.current.get(layer.id)?.data;
    expect(data?.type === "rows" && data.audit?.drops).toEqual([
      { reason: "nullCoordinate", count: 500 },
    ]);
  });

  it("runs lat/lng time filters as raw sql without waiting for spatial", async () => {
    spatialAvailability.value = "loading";
    const layer = createQueryableLayer();
    const timedLayer = {
      ...layer,
      timeColumn: layer.source.queryColumns[0]?.id,
    };
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 5,
    });

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [timedLayer],
          workspaceId,
          overlay: {
            aoi: undefined,
            timeRange: {
              start: "2026-01-01T00:00:00.000Z",
              end: "2026-01-31T23:59:59.000Z",
            },
          },
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      expect(result.current.get(timedLayer.id)?.data?.type).toBe("rows");
    });

    expect(ensureSpatialMock).not.toHaveBeenCalled();
    expect(getDataSql()[0]).toContain("BETWEEN");
    expect(getDataSql()[0]).not.toContain("ST_");
  });

  it("does not query a layer with no data source", () => {
    const layer = MapLayer.makeEmpty("Cases");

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

    expect(runStructuredQueryWithMetadataMock).not.toHaveBeenCalled();
    expect(result.current.get(layer.id)?.data).toBeUndefined();
    expect(result.current.get(layer.id)?.isLoading).toBe(false);
  });

  it("does not query a layer whose geo binding does not resolve", () => {
    const queryable = createQueryableLayer();
    const layer: MapLayer.T = {
      ...queryable,
      geoBinding: {
        type: "latLngColumns",
        latitude: uuid<QueryColumn.Id>(),
        longitude: uuid<QueryColumn.Id>(),
      },
    };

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

    expect(runStructuredQueryWithMetadataMock).not.toHaveBeenCalled();
    expect(result.current.get(layer.id)?.data).toBeUndefined();
    expect(result.current.get(layer.id)?.isLoading).toBe(false);
  });

  it("runs separate queries and retains rows for two queryable layers", async () => {
    const firstLayer = createQueryableLayer();
    const secondLayer = createQueryableLayer();
    mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 3,
      dataRows: [{ cases: 1 }],
    });

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [firstLayer, secondLayer],
          workspaceId,
          overlay: EMPTY_MAP_OVERLAY,
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      expect(result.current.get(firstLayer.id)?.data?.type).toBe("rows");
      expect(result.current.get(secondLayer.id)?.data?.type).toBe("rows");
    });

    // Each layer keeps its own result rather than sharing one cache entry.
    expect(result.current.get(firstLayer.id)?.data).not.toBe(
      result.current.get(secondLayer.id)?.data,
    );
  });

  it("runs a plain lat/lng layer with no injected LIMIT and without consulting the auto-limit resolver", async () => {
    // Wires in the real `runStructuredQueryWithMetadata` (rather than the
    // mock every other test in this file uses) so this proves the actual
    // guarantee: `makeExecutableQueryFromManualQuery` is not merely uncalled in
    // some mock's bookkeeping, it is not consulted by the real execution
    // path, and the SQL that reaches `WorkspaceQuerySession.runQuery` is the
    // compiled overlay SQL verbatim, with no LIMIT clause appended anywhere
    // along the way. This is the hidden 100-row cap the point loader exists
    // to keep replaced: a large layer is aggregated, never silently truncated.
    runStructuredQueryWithMetadataMock.mockImplementation(
      realRunStructuredQueryWithMetadata,
    );
    const layer = createQueryableLayer();
    const expectedSql = structuredQueryToSql(layer.source);
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 9_000,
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
      expect(result.current.get(layer.id)?.data?.type).toBe("rows");
    });

    expect(makeExecutableQueryFromManualQueryMock).not.toHaveBeenCalled();
    expect(expectedSql).not.toMatch(/limit/i);
    expect(getDataSql()).toEqual([expectedSql]);
  });
});
