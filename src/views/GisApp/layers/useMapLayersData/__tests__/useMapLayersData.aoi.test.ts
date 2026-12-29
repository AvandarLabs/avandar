// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { renderHook, waitFor } from "@/test-utils";
import { mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  createQueryableLayer,
  UNIT_SQUARE,
  wrapperForHook,
} from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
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

describe("useMapLayersData AOI filters", () => {
  const workspaceId = uuid<Workspace.Id>();

  beforeEach(() => {
    ensureSpatialMock.mockReset();
    runStructuredQueryWithMetadataMock.mockReset();
    runSpatialQueryMock.mockReset();
    spatialAvailability.value = "available";
  });

  it("reports unavailable Spatial for lat/lng when an aoi is applied", () => {
    spatialAvailability.value = "unavailable";
    const layer = createQueryableLayer();

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          overlay: { aoi: UNIT_SQUARE, timeRange: undefined },
        });
      },
      { wrapper: wrapperForHook },
    );

    expect(runStructuredQueryWithMetadataMock).not.toHaveBeenCalled();
    expect(runSpatialQueryMock).not.toHaveBeenCalled();
    expect(result.current.get(layer.id)?.error?.message).toMatch(/spatial/i);
  });

  it("waits for Spatial before running lat/lng with an aoi", () => {
    spatialAvailability.value = "loading";
    const layer = createQueryableLayer();

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          overlay: { aoi: UNIT_SQUARE, timeRange: undefined },
        });
      },
      { wrapper: wrapperForHook },
    );

    expect(runStructuredQueryWithMetadataMock).not.toHaveBeenCalled();
    expect(ensureSpatialMock).not.toHaveBeenCalled();
    expect(result.current.get(layer.id)?.isLoading).toBe(true);
  });

  it("runs lat/lng aoi filters as raw sql with spatial functions", async () => {
    const layer = createQueryableLayer();
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock,
      mappableRowCount: 7,
    });

    const { result } = renderHook(
      () => {
        return useMapLayersData({
          jitterSalt: "test-map-salt",
          layers: [layer],
          workspaceId,
          overlay: { aoi: UNIT_SQUARE, timeRange: undefined },
        });
      },
      { wrapper: wrapperForHook },
    );

    await waitFor(() => {
      expect(result.current.get(layer.id)?.data?.type).toBe("rows");
    });

    expect(getDataSql()[0]).toContain("ST_Point");
    expect(getDataSql()[0]).toContain("ST_Intersects");
  });
});
