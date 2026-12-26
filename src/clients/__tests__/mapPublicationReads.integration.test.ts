import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { loadPublishMaps } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { createMapSnapshotFromMapId } from "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId";
import {
  getSentSql,
  mockDuckDb,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/__tests__/compileMapSnapshot.testHelpers";
import {
  createConceptPublicationFixture,
  createMapLayerWithContributor,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { PublishMap } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";

function _getBlockers(options: Readonly<{
  maps: readonly PublishMap[];
  settings: PublishSettings.T;
}>): ReturnType<typeof planPublishDatasets>["blockers"] {
  return planPublishDatasets({
    ...options,
    datasets: [],
    charts: [],
    pageFilterColumns: [],
  }).blockers;
}

const {
  getMapByIdMock,
  getDatasetsMock,
  getDatasetColumnsMock,
  getConceptAttributesMock,
  getMappingsMock,
  getVirtualDatasetsMock,
  runQueryMock,
} = vi.hoisted(() => {
  return {
    getMapByIdMock: vi.fn(),
    getDatasetsMock: vi.fn(),
    getDatasetColumnsMock: vi.fn(),
    getConceptAttributesMock: vi.fn(),
    getMappingsMock: vi.fn(),
    getVirtualDatasetsMock: vi.fn(),
    runQueryMock: vi.fn(),
  };
});

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return { AvaMapClient: { getById: getMapByIdMock, getJitterSalt: vi.fn().mockResolvedValue("map-salt") } };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAll: getDatasetsMock } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: getDatasetColumnsMock } };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: { getAll: getVirtualDatasetsMock } };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return { ConceptAttributeClient: { getAll: getConceptAttributesMock } };
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return { DatasetColumnMappingClient: { getAll: getMappingsMock } };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { ensureSpatial: vi.fn().mockResolvedValue(true) } };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

describe("map publication reads", () => {
  const fixture = createMapPublicationFixture();
  const { dashboard, map, dataset, datasetColumns } = fixture;
  const dynamicMap: typeof map = {
    ...map,
    config: { ...map.config, layers: [{
      ...fixture.layer,
      source: {
        ...fixture.layer.source,
        nestedSubquery: {
          type: "subquery",
          id: "dynamic",
          sql: "SELECT * FROM query_table(table_name)",
          alias: "clinics",
        },
      },
    }] },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getMapByIdMock.mockResolvedValue(map);
    getDatasetsMock.mockResolvedValue([dataset]);
    getDatasetColumnsMock.mockResolvedValue(datasetColumns);
    getConceptAttributesMock.mockResolvedValue([]);
    getMappingsMock.mockResolvedValue([]);
    getVirtualDatasetsMock.mockResolvedValue([]);
    mockDuckDb(runQueryMock, { rows: [{ lat: 40, lon: -73, notes: "Open" }] });
  });

  it("plans each public map once using hydrated popup fields", async () => {
    await expect(loadPublishMaps({ dashboard, visibility: "public" })).resolves.toEqual([{
      mapId: map.id,
      name: "Clinics map",
      reads: [{ datasetId: dataset.id, datasetName: "Clinics", columnNames: ["lat", "lon", "notes"] }],
    }]);
    expect(getMapByIdMock).toHaveBeenCalledTimes(1);
  });

  it("uses current column names for both the plan and snapshot queries", async () => {
    getDatasetColumnsMock.mockResolvedValue(datasetColumns.map((column) => {
      return column.name === "lat" ? { ...column, name: "latitude" } : column;
    }));
    mockDuckDb(runQueryMock, { rows: [{ latitude: 40, lon: -73, notes: "Open" }] });

    const [planned] = await loadPublishMaps({ dashboard, visibility: "public" });
    const snapshot = await createMapSnapshotFromMapId({ mapId: map.id, workspaceId: map.workspaceId });

    expect(planned!.reads).toEqual([{
      datasetId: dataset.id,
      datasetName: "Clinics",
      columnNames: ["latitude", "lon", "notes"],
    }]);
    const sql = getSentSql(runQueryMock).join("\n");
    expect(sql).toContain('"latitude"');
    expect(sql).toContain('"notes"');
    expect(sql).not.toContain('"lat"');
    expect(snapshot.layers[0]!.featureCollection.features[0]!.properties).toMatchObject({ notes: "Open" });
  });

  it("plans mapped case-type datasets while the snapshot queries the case-type view", async () => {
    const concept = createConceptPublicationFixture(fixture);
    getMapByIdMock.mockResolvedValue({ ...map, config: { ...map.config, layers: [concept.layer] } });
    getConceptAttributesMock.mockResolvedValue(concept.conceptAttributes);
    getMappingsMock.mockResolvedValue(concept.datasetColumnMappings);

    const [planned] = await loadPublishMaps({ dashboard, visibility: "public" });
    const snapshot = await createMapSnapshotFromMapId({ mapId: map.id, workspaceId: map.workspaceId });

    expect(planned!.reads).toEqual([{
      datasetId: dataset.id,
      datasetName: "Clinics",
      columnNames: "unknown",
    }]);
    expect(getSentSql(runQueryMock).join("\n")).toContain('"notes"');
    expect(getSentSql(runQueryMock).join("\n")).toContain(concept.layer.source.dataSource!.id);
    expect(snapshot.layers[0]!.featureCollection.features[0]!.properties).toMatchObject({ notes: "Open" });
  });

  it("reads no maps or metadata for a workspace publish", async () => {
    await expect(loadPublishMaps({ dashboard, visibility: "workspace" })).resolves.toEqual([]);
    expect(getMapByIdMock).not.toHaveBeenCalled();
    expect(getDatasetsMock).not.toHaveBeenCalled();
    expect(getMappingsMock).not.toHaveBeenCalled();
  });

  it("returns no map reads when a public page has no maps", async () => {
    await expect(loadPublishMaps({ dashboard: { ...dashboard, config: {} }, visibility: "public" })).resolves.toEqual([]);
    expect(getMapByIdMock).not.toHaveBeenCalled();
  });

  it("stops planning when the map is unavailable", async () => {
    getMapByIdMock.mockResolvedValue(undefined);
    await expect(loadPublishMaps({ dashboard, visibility: "public" })).rejects.toThrow("unavailable");
    expect(getDatasetsMock).not.toHaveBeenCalled();
  });

  it("stops planning when the map belongs to another workspace", async () => {
    getMapByIdMock.mockResolvedValue({ ...map, workspaceId: uuid<Workspace.Id>() });
    await expect(loadPublishMaps({ dashboard, visibility: "public" })).rejects.toThrow("outside this workspace");
    expect(getDatasetsMock).not.toHaveBeenCalled();
  });

  it("uses the same filter validation for planning and snapshot creation", async () => {
    const config = AvaMapConfigSchema.fromJson({
      ...map.config,
      layers: [{
        ...fixture.layer,
        source: {
          ...fixture.layer.source,
          filters: { type: "group", combinator: "AND", rules: [{ type: "rule", id: "filter", columnName: "region", operator: "=", value: "North" }] },
        },
      }],
    });
    getMapByIdMock.mockResolvedValue({ ...map, config });
    await expect(loadPublishMaps({ dashboard, visibility: "public" })).rejects.toMatchObject({ reason: "filtersNoLongerApply" });
    await expect(createMapSnapshotFromMapId({ mapId: map.id, workspaceId: map.workspaceId })).rejects.toMatchObject({ reason: "filtersNoLongerApply" });
    expect(runQueryMock).not.toHaveBeenCalled();
  });

  it("stops planning when workspace metadata cannot be read", async () => {
    getMappingsMock.mockRejectedValue(new Error("Metadata unavailable"));
    await expect(loadPublishMaps({ dashboard, visibility: "public" })).rejects.toMatchObject({
      name: "MapPublishInputError",
      mapId: map.id,
      mapName: map.name,
      cause: { message: "Metadata unavailable" },
    });
  });

  it.each(["join", "nested", "subqueryJoin"] as const)(
    "checks the second dataset read by a %s against its publication limits",
    async (kind) => {
      const contributor = createMapPublicationFixture({
        name: "Eligibility",
        columnNames: ["flag", "group_id", "label"],
      });
      const layer = createMapLayerWithContributor({
        layer: fixture.layer,
        tableName: contributor.dataset.id,
        kind,
      });
      getMapByIdMock.mockResolvedValue({ ...map, config: { ...map.config, layers: [layer] } });
      getDatasetsMock.mockResolvedValue([dataset, contributor.dataset]);
      getDatasetColumnsMock.mockResolvedValue([...datasetColumns, ...contributor.datasetColumns]);

      const maps = await loadPublishMaps({ dashboard, visibility: "public" });
      await createMapSnapshotFromMapId({ mapId: map.id, workspaceId: map.workspaceId });

      expect(getSentSql(runQueryMock).join("\n")).toContain(contributor.dataset.id);
      expect(maps[0]!.reads).toContainEqual({
        datasetId: contributor.dataset.id,
        datasetName: "Eligibility",
        columnNames: "unknown",
      });
      expect(_getBlockers({
        maps,
        settings: {
          version: 1,
          slices: { [contributor.dataset.id]: { mode: "custom", columns: ["flag"], rowFilters: [] } },
        },
      })).toContainEqual({
        kind: "map_shows_held_back_data",
        mapName: map.name,
        datasetId: contributor.dataset.id,
        datasetName: "Eligibility",
        reason: "unknown",
      });
    },
  );

  it.each(["join", "nested", "subqueryJoin"] as const)(
    "checks case-type contributors reached through a %s",
    async (kind) => {
      const contributor = createMapPublicationFixture({
        name: "Eligibility",
        columnNames: ["flag", "group_id", "label"],
      });
      const concept = createConceptPublicationFixture(contributor);
      const tableName = `concept_${concept.layer.source.dataSource!.id}`;
      const layer = createMapLayerWithContributor({ layer: fixture.layer, tableName, kind });
      getMapByIdMock.mockResolvedValue({ ...map, config: { ...map.config, layers: [layer] } });
      getDatasetsMock.mockResolvedValue([dataset, contributor.dataset]);
      getDatasetColumnsMock.mockResolvedValue([...datasetColumns, ...contributor.datasetColumns]);
      getConceptAttributesMock.mockResolvedValue(concept.conceptAttributes);
      getMappingsMock.mockResolvedValue(concept.datasetColumnMappings);

      const maps = await loadPublishMaps({ dashboard, visibility: "public" });
      await createMapSnapshotFromMapId({ mapId: map.id, workspaceId: map.workspaceId });

      expect(getSentSql(runQueryMock).join("\n")).toContain(tableName);
      expect(_getBlockers({
        maps,
        settings: {
          version: 1,
          slices: { [contributor.dataset.id]: {
            mode: "custom",
            columns: ["flag", "group_id", "label"],
            rowFilters: [{ kind: "range_number", columnName: "flag", min: 2 }],
          } },
        },
      })).toContainEqual({
        kind: "map_shows_held_back_data",
        mapName: map.name,
        datasetId: contributor.dataset.id,
        datasetName: "Eligibility",
        reason: "rows",
      });
    },
  );

  it("checks a nonprojected filter using its hydrated column ID and current name", async () => {
    const columns = datasetColumns.map(QueryColumn.makeFromDatasetColumn);
    const layer = {
      ...fixture.layer,
      popup: { columnIds: [], action: undefined },
      source: {
        ...fixture.layer.source,
        sourceColumns: columns,
        filters: {
          type: "group" as const,
          combinator: "AND" as const,
          rules: [{ type: "rule" as const, columnId: columns[2]!.id, operator: "=" as const, value: "Open" }],
        },
      },
    };
    getMapByIdMock.mockResolvedValue({ ...map, config: { ...map.config, layers: [layer] } });
    getDatasetColumnsMock.mockResolvedValue(datasetColumns.map((column) => {
      return column.name === "notes" ? { ...column, name: "availability" } : column;
    }));

    const maps = await loadPublishMaps({ dashboard, visibility: "public" });
    await createMapSnapshotFromMapId({ mapId: map.id, workspaceId: map.workspaceId });

    expect(getSentSql(runQueryMock).join("\n")).toContain('lower("availability") =');
    expect(maps[0]!.reads).toEqual([{
      datasetId: dataset.id,
      datasetName: dataset.name,
      columnNames: ["lat", "lon", "availability"],
    }]);
    expect(_getBlockers({ maps, settings: {
      version: 1,
      slices: { [dataset.id]: { mode: "custom", columns: ["lat", "lon"], rowFilters: [] } },
    } })).toContainEqual({
      kind: "map_shows_held_back_data",
      mapName: map.name,
      datasetId: dataset.id,
      datasetName: dataset.name,
      reason: "columns",
      columnNames: ["availability"],
    });
    expect(_getBlockers({ maps, settings: {
      version: 1,
      slices: { [dataset.id]: { mode: "custom", columns: ["lat", "lon", "availability"], rowFilters: [] } },
    } })).toEqual([]);
  });

  it("stops public planning for a query with dynamic relation inputs", async () => {
    getMapByIdMock.mockResolvedValue(dynamicMap);
    await expect(loadPublishMaps({ dashboard, visibility: "public" })).rejects.toThrow();
  });

  it("leaves workspace maps live even when their query inputs are dynamic", async () => {
    getMapByIdMock.mockResolvedValue(dynamicMap);
    await expect(loadPublishMaps({ dashboard, visibility: "workspace" })).resolves.toEqual([]);
    expect(getMapByIdMock).not.toHaveBeenCalled();
  });

  it("allows a known public map when restrictions concern another dataset", async () => {
    const other = createMapPublicationFixture();
    getDatasetsMock.mockResolvedValue([dataset, other.dataset]);
    const maps = await loadPublishMaps({ dashboard, visibility: "public" });
    expect(_getBlockers({ maps, settings: {
      version: 1,
      slices: { [other.dataset.id]: { mode: "custom", columns: ["notes"], rowFilters: [] } },
    } })).toEqual([]);
  });
});
