import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { createQueryResult } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { createSpatialEnvelopeResult } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import { runMapLayerQuery } from "@/views/GisApp/layers/useMapLayersData/runMapLayerQuery/runMapLayerQuery";
import {
  createQueryableLayer,
  createSpatialLayer,
  EMPTY_MAP_OVERLAY,
} from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryRelationAssertion } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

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

beforeEach(() => {
  vi.clearAllMocks();
});

function _runLayer({
  layer,
  assertQueryRelations,
  rebuildVirtualDatasets,
}: Readonly<{
  layer: MapLayer.T;
  assertQueryRelations?: QueryRelationAssertion;
  rebuildVirtualDatasets?: boolean;
}>) {
  return runMapLayerQuery({
    layer,
    context: {
      stack: [layer],
      workspaceId: uuid<Workspace.Id>(),
      zoomBand: 7,
      simplificationReferenceLatitude: 0,
      datasets: [],
      datasetColumns: [],
      overlay: EMPTY_MAP_OVERLAY,
      jitterSalt: "map-salt",
      assertQueryRelations,
      rebuildVirtualDatasets,
    },
  });
}

describe("map query derived rows", () => {
  it.each([
    {
      kind: "spatial",
      layer: createSpatialLayer(),
      result: createSpatialEnvelopeResult([]),
    },
    {
      kind: "lat/lng",
      layer: createQueryableLayer(),
      result: createQueryResult([]),
    },
  ])(
    "passes the rebuild choice to every query of a $kind layer",
    async ({ layer, result }) => {
      runQueryMock.mockResolvedValue(result);
      await _runLayer({ layer, rebuildVirtualDatasets: true });
      const rebuilds = runQueryMock.mock.calls.map(([options]) => {
        return options.rebuildVirtualDatasets;
      });
      expect(new Set(rebuilds)).toEqual(new Set([true]));
    },
  );
});

describe("map query publication validation", () => {
  it("requires the spatial query to pass its publication assertion", async () => {
    const assertQueryRelations = vi.fn(() => {
      throw new Error("Limited contributor");
    });
    runQueryMock.mockImplementation(
      async (options: { assertQueryRelations: QueryRelationAssertion }) => {
        await options.assertQueryRelations({
          conceptRelations: [],
          namedDatasetIds: [],
          rawSql: "SELECT 1",
          isNested: false,
        });
      },
    );
    await expect(
      _runLayer({ layer: createSpatialLayer(), assertQueryRelations }),
    ).rejects.toThrow("Limited contributor");
    expect(assertQueryRelations).toHaveBeenCalledOnce();
    expect(runStructuredMock).not.toHaveBeenCalled();
  });

  it("requires compiled SQL for a query with publication validation", async () => {
    const layer = createQueryableLayer();
    const incomplete = {
      ...layer,
      source: { ...layer.source, queryColumns: [] },
    };
    await expect(
      _runLayer({ layer: incomplete, assertQueryRelations: vi.fn() }),
    ).rejects.toThrow("require compiled SQL");
    expect(runStructuredMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
  });

  it("uses the structured fallback for an ordinary workspace map query", async () => {
    const layer = createQueryableLayer();
    const result = createQueryResult([]);
    runStructuredMock.mockResolvedValue({ result, didAutoLimit: false });
    await expect(
      _runLayer({
        layer: { ...layer, source: { ...layer.source, queryColumns: [] } },
      }),
    ).resolves.toEqual({
      type: "rows",
      queryResult: result,
      didAutoLimit: false,
    });
    expect(runStructuredMock).toHaveBeenCalledOnce();
  });
});
