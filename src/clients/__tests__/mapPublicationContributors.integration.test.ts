import { vi, describe, expect, it } from "vitest";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { loadPublishMapInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import { getSentSql } from "@/clients/maps/MapSnapshot/compileMapSnapshot/__tests__/compileMapSnapshot.testHelpers";
import { createMapSnapshotFromMapId } from "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId";
import {
  createConceptPublicationFixture,
  createMapLayerWithContributor,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import {
  getPublicationBlockers,
  getMapByIdMock,
  getDatasetsMock,
  getDatasetColumnsMock,
  getConceptAttributesMock,
  getMappingsMock,
  runQueryMock,
  fixture,
  dashboard,
  map,
  dataset,
  datasetColumns,
  dynamicMap,
} from "./mapPublicationReadTestHelpers";

async function readPublishMaps(
  options: Parameters<typeof loadPublishMapInputs>[0],
) {
  return (await loadPublishMapInputs(options)).maps;
}

describe("map publication reads", () => {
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
      getMapByIdMock.mockResolvedValue({
        ...map,
        config: { ...map.config, layers: [layer] },
      });
      getDatasetsMock.mockResolvedValue([dataset, contributor.dataset]);
      getDatasetColumnsMock.mockResolvedValue([
        ...datasetColumns,
        ...contributor.datasetColumns,
      ]);

      const maps = await readPublishMaps({ dashboard, visibility: "public" });
      await createMapSnapshotFromMapId({
        mapId: map.id,
        workspaceId: map.workspaceId,
      });

      expect(getSentSql(runQueryMock).join("\n")).toContain(
        contributor.dataset.id,
      );
      expect(maps[0]!.reads).toContainEqual({
        datasetId: contributor.dataset.id,
        datasetName: "Eligibility",
        columnNames: "unknown",
        availableColumns: ["flag", "group_id", "label"],
      });
      expect(
        getPublicationBlockers({
          maps,
          settings: {
            version: 1,
            slices: {
              [contributor.dataset.id]: {
                mode: "custom",
                columns: ["flag"],
                rowFilters: [],
              },
            },
          },
        }),
      ).toContainEqual({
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
      const layer = createMapLayerWithContributor({
        layer: fixture.layer,
        tableName,
        kind,
      });
      getMapByIdMock.mockResolvedValue({
        ...map,
        config: { ...map.config, layers: [layer] },
      });
      getDatasetsMock.mockResolvedValue([dataset, contributor.dataset]);
      getDatasetColumnsMock.mockResolvedValue([
        ...datasetColumns,
        ...contributor.datasetColumns,
      ]);
      getConceptAttributesMock.mockResolvedValue(concept.conceptAttributes);
      getMappingsMock.mockResolvedValue(concept.datasetColumnMappings);

      const maps = await readPublishMaps({ dashboard, visibility: "public" });
      await createMapSnapshotFromMapId({
        mapId: map.id,
        workspaceId: map.workspaceId,
      });

      expect(getSentSql(runQueryMock).join("\n")).toContain(tableName);
      expect(
        getPublicationBlockers({
          maps,
          settings: {
            version: 1,
            slices: {
              [contributor.dataset.id]: {
                mode: "custom",
                columns: ["flag", "group_id", "label"],
                rowFilters: [
                  { kind: "range_number", columnName: "flag", min: 2 },
                ],
              },
            },
          },
        }),
      ).toContainEqual({
        kind: "map_shows_held_back_data",
        mapName: map.name,
        datasetId: contributor.dataset.id,
        datasetName: "Eligibility",
        reason: "rows",
      });
    },
  );

  it("reads a renamed nonprojected filter column by hydrated ID and blocks publication when it is held back", async () => {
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
          rules: [
            {
              type: "rule" as const,
              columnId: columns[2]!.id,
              operator: "=" as const,
              value: "Open",
            },
          ],
        },
      },
    };
    getMapByIdMock.mockResolvedValue({
      ...map,
      config: { ...map.config, layers: [layer] },
    });
    getDatasetColumnsMock.mockResolvedValue(
      datasetColumns.map((column) => {
        return column.name === "notes"
          ? { ...column, name: "availability" }
          : column;
      }),
    );

    const maps = await readPublishMaps({ dashboard, visibility: "public" });
    await createMapSnapshotFromMapId({
      mapId: map.id,
      workspaceId: map.workspaceId,
    });

    expect(getSentSql(runQueryMock).join("\n")).toContain(
      'lower("availability") =',
    );
    expect(maps[0]!.reads).toEqual([
      {
        datasetId: dataset.id,
        datasetName: dataset.name,
        columnNames: ["lat", "lon", "availability"],
        availableColumns: ["lat", "lon", "availability"],
      },
    ]);
    expect(
      getPublicationBlockers({
        maps,
        settings: {
          version: 1,
          slices: {
            [dataset.id]: {
              mode: "custom",
              columns: ["lat", "lon"],
              rowFilters: [],
            },
          },
        },
      }),
    ).toContainEqual({
      kind: "map_shows_held_back_data",
      mapName: map.name,
      datasetId: dataset.id,
      datasetName: dataset.name,
      reason: "columns",
      columnNames: ["availability"],
    });
    expect(
      getPublicationBlockers({
        maps,
        settings: {
          version: 1,
          slices: {
            [dataset.id]: {
              mode: "custom",
              columns: ["lat", "lon", "availability"],
              rowFilters: [],
            },
          },
        },
      }),
    ).toEqual([]);
  });

  it("stops public planning for a query with dynamic relation inputs", async () => {
    getMapByIdMock.mockResolvedValue(dynamicMap);
    await expect(
      readPublishMaps({ dashboard, visibility: "public" }),
    ).rejects.toThrow();
  });

  it("leaves workspace maps live even when their query inputs are dynamic", async () => {
    getMapByIdMock.mockResolvedValue(dynamicMap);
    await expect(
      readPublishMaps({ dashboard, visibility: "workspace" }),
    ).resolves.toEqual([]);
    expect(getMapByIdMock).not.toHaveBeenCalled();
  });

  it("allows a known public map when restrictions concern another dataset", async () => {
    const other = createMapPublicationFixture();
    getDatasetsMock.mockResolvedValue([dataset, other.dataset]);
    const maps = await readPublishMaps({ dashboard, visibility: "public" });
    expect(
      getPublicationBlockers({
        maps,
        settings: {
          version: 1,
          slices: {
            [other.dataset.id]: {
              mode: "custom",
              columns: ["notes"],
              rowFilters: [],
            },
          },
        },
      }),
    ).toEqual([]);
  });
});

await vi.hoisted(async () => {
  await import("./mapPublicationReadTestHelpers");
});
