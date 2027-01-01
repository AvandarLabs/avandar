import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { getCompileMetadataFromMapLayer } from "@/clients/maps/MapLayerSpatialQuery/getCompileMetadataFromMapLayer/getCompileMetadataFromMapLayer";
import { PointCoordinateAuditColumns } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/compilePointCoordinateAuditSql";
import {
  POINT_AGGREGATE_MAX_CELLS,
  POINT_AGGREGATE_ROW_THRESHOLD,
} from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import { POINT_AGGREGATE_CELL_COUNT_COLUMN } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/runPointLayerQuery";
import { createQueryResult } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { createPolygonFilterLayer } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import { runLatLngLayer } from "@/views/GisApp/layers/useMapLayersData/runLatLngLayer";
import {
  createQueryableLayer,
  EMPTY_MAP_OVERLAY,
} from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { MapLayerDataResult } from "@/views/GisApp/layers/MapLayerDataResult.types";

const { runQueryMock, runStructuredMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn(), runStructuredMock: vi.fn() };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});
vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: runStructuredMock };
  },
);

const WORKSPACE_ID = uuid<Workspace.Id>();

/** Runs one lat/lng layer, drawn over `filterLayer` when it filters by one. */
async function _runLayer(
  options: Readonly<{
    layer: MapLayer.T;
    filterLayer?: MapLayer.T;
    publication?: Pick<
      Parameters<typeof runLatLngLayer>[0],
      "requireCompleteLocationSources" | "onLocationSourcesRead"
    >;
  }>,
): Promise<MapLayerDataResult> {
  const { layer, filterLayer } = options;
  const stack = filterLayer ? [filterLayer, layer] : [layer];
  return await runLatLngLayer({
    layer,
    stack,
    workspaceId: WORKSPACE_ID,
    overlay: EMPTY_MAP_OVERLAY,
    zoomBand: 1,
    simplificationReferenceLatitude: 0,
    resolveMetadata: (stackedLayer) => {
      return getCompileMetadataFromMapLayer({
        layer: stackedLayer,
        stack,
        datasets: [],
        datasetColumns: [],
      });
    },
    ...options.publication,
  });
}

/** Answers the audit with `rowCount` rows and every other query with none. */
function _mockRowCount(rowCount: number): void {
  runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
    if (rawSql.includes(POINT_AGGREGATE_CELL_COUNT_COLUMN)) {
      return createQueryResult([{ [POINT_AGGREGATE_CELL_COUNT_COLUMN]: 1 }]);
    }
    return createQueryResult(
      rawSql.includes(PointCoordinateAuditColumns.sourceRowCount)
        ? [
            {
              [PointCoordinateAuditColumns.sourceRowCount]: rowCount,
              [PointCoordinateAuditColumns.mappableRowCount]: rowCount,
              [PointCoordinateAuditColumns.distinctCoordinateCount]: rowCount,
            },
          ]
        : [],
    );
  });
}

describe("runLatLngLayer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _mockRowCount(1);
  });

  it.each([
    { rows: "a few rows", rowCount: 1, queryCount: 2 },
    {
      rows: "rows DuckDB aggregates",
      rowCount: POINT_AGGREGATE_ROW_THRESHOLD + POINT_AGGREGATE_MAX_CELLS + 1,
      queryCount: 3,
    },
  ])(
    "reads complete locations in every query of a published layer with $rows",
    async ({ rowCount, queryCount }) => {
      const onLocationSourcesRead = vi.fn();
      const filterLayer = createPolygonFilterLayer();
      _mockRowCount(rowCount);

      await _runLayer({
        layer: {
          ...createQueryableLayer(),
          spatialFilter: { layerId: filterLayer.id },
        },
        filterLayer,
        publication: {
          requireCompleteLocationSources: true,
          onLocationSourcesRead,
        },
      });

      expect(runQueryMock).toHaveBeenCalledTimes(queryCount);
      runQueryMock.mock.calls.forEach(([query]) => {
        expect(query).toMatchObject({
          workspaceId: WORKSPACE_ID,
          requireCompleteLocationSources: true,
        });
        expect(query.onLocationSourcesRead).toBe(onLocationSourcesRead);
      });
      const filterDatasetId = filterLayer.source.dataSource!.id;
      expect(runQueryMock.mock.calls.at(-1)![0].rawSql).toContain(
        filterDatasetId,
      );
    },
  );

  it("refuses to publish a layer it cannot compile", async () => {
    const layer = createQueryableLayer();

    await expect(
      _runLayer({
        layer: { ...layer, source: { ...layer.source, queryColumns: [] } },
        publication: { requireCompleteLocationSources: true },
      }),
    ).rejects.toThrow("require compiled SQL");

    expect(runQueryMock).not.toHaveBeenCalled();
    expect(runStructuredMock).not.toHaveBeenCalled();
  });

  it("reads a live map the ordinary way", async () => {
    await _runLayer({ layer: createQueryableLayer() });

    expect(runQueryMock).toHaveBeenCalledTimes(2);
    runQueryMock.mock.calls.forEach(([query]) => {
      expect(query.requireCompleteLocationSources).toBeUndefined();
      expect(query.onLocationSourcesRead).toBeUndefined();
    });
  });
});
