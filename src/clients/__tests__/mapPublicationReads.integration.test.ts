import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema";
import { loadPublishMapInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import {
  getSentSql,
  mockDuckDb,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/__tests__/compileMapSnapshot.testHelpers";
import { createMapSnapshotFromMapId } from "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId";
import { makeLocationSettingsForTest } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { createConceptPublicationFixture } from "./mapPublication.fixtures";
import {
  getMapByIdMock,
  getDatasetsMock,
  getDatasetColumnsMock,
  getConceptAttributesMock,
  getMappingsMock,
  getVirtualDatasetsMock,
  getLocatedDatasetsMock,
  getPublicationBlockers,
  runQueryMock,
  fixture,
  dashboard,
  map,
  dataset,
  datasetColumns,
} from "./mapPublicationReadTestHelpers";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Workspace } from "$/models/Workspace/Workspace";

async function readPublishMaps(
  options: Parameters<typeof loadPublishMapInputs>[0],
) {
  return (await loadPublishMapInputs(options)).maps;
}

describe("map publication reads", () => {
  it("plans each public map once using hydrated popup fields", async () => {
    await expect(
      readPublishMaps({ dashboard, visibility: "public" }),
    ).resolves.toEqual([
      {
        mapId: map.id,
        name: "Clinics map",
        reads: [
          {
            datasetId: dataset.id,
            datasetName: "Clinics",
            columnNames: ["lat", "lon", "notes"],
            availableColumns: ["lat", "lon", "notes"],
          },
        ],
      },
    ]);
    expect(getMapByIdMock).toHaveBeenCalledTimes(1);
  });

  it("shares workspace metadata across distinct public maps", async () => {
    const secondMap = { ...map, id: uuid<typeof map.id>() };
    getMapByIdMock.mockImplementation(async ({ id }) => {
      return id === map.id ? map : secondMap;
    });
    await readPublishMaps({
      dashboard: {
        ...dashboard,
        config: {
          content: [
            { type: "Map", props: { id: "map-a", mapId: map.id } },
            { type: "Map", props: { id: "map-b", mapId: secondMap.id } },
          ],
        },
      },
      visibility: "public",
    });
    expect(getMapByIdMock).toHaveBeenCalledTimes(2);
    expect(getDatasetsMock).toHaveBeenCalledTimes(1);
    expect(getDatasetColumnsMock).toHaveBeenCalledTimes(1);
    expect(getConceptAttributesMock).toHaveBeenCalledTimes(1);
    expect(getVirtualDatasetsMock).toHaveBeenCalledTimes(1);
    expect(getMappingsMock).not.toHaveBeenCalled();
  });

  it("uses current column names for both the plan and snapshot queries", async () => {
    getDatasetColumnsMock.mockResolvedValue(
      datasetColumns.map((column) => {
        return column.name === "lat" ? { ...column, name: "latitude" } : column;
      }),
    );
    mockDuckDb(runQueryMock, {
      rows: [{ latitude: 40, lon: -73, notes: "Open" }],
    });

    const [planned] = await readPublishMaps({
      dashboard,
      visibility: "public",
    });
    const snapshot = await createMapSnapshotFromMapId({
      mapId: map.id,
      workspaceId: map.workspaceId,
    });

    expect(planned!.reads).toEqual([
      {
        datasetId: dataset.id,
        datasetName: "Clinics",
        columnNames: ["latitude", "lon", "notes"],
        availableColumns: ["latitude", "lon", "notes"],
      },
    ]);
    const sql = getSentSql(runQueryMock).join("\n");
    expect(sql).toContain('"latitude"');
    expect(sql).toContain('"notes"');
    expect(sql).not.toContain('"lat"');
    expect(
      snapshot.layers[0]!.featureCollection.features[0]!.properties,
    ).toMatchObject({ notes: "Open" });
  });

  describe("with a located dataset", () => {
    const matchColumnId = datasetColumns[2]!.id;
    /** The map listing its own two fields, and a renamed match column. */
    const listedMap = {
      ...map,
      config: {
        ...map.config,
        layers: [
          {
            ...fixture.layer,
            popup: {
              columnIds: [fixture.layer.source.queryColumns[0]!.id],
              action: undefined,
            },
          },
        ],
      },
    };

    beforeEach(() => {
      getMapByIdMock.mockResolvedValue(listedMap);
      getDatasetColumnsMock.mockResolvedValue(
        datasetColumns.map((column) => {
          return column.id === matchColumnId
            ? { ...column, name: "address_quality" }
            : column;
        }),
      );
      getLocatedDatasetsMock.mockResolvedValue({
        bindings: [
          makeLocationSettingsForTest({
            workspaceId: datasetColumns[0]!.workspaceId,
            datasetId: dataset.id,
            latitudeColumnId: datasetColumns[0]!.id,
            longitudeColumnId: datasetColumns[1]!.id,
            matchColumnId,
          }),
        ],
        locatedDatasets: new Map([[dataset.id, matchColumnId]]),
        assertSourcesCurrent: vi.fn(),
      });
      mockDuckDb(runQueryMock, {
        rows: [{ lat: 40, lon: -73, address_quality: "city" }],
      });
    });

    it("plans the columns the published map reads, compiling the map it planned", async () => {
      const captured = await loadPublishMapInputs({
        dashboard,
        visibility: "public",
      });

      const snapshot = await createMapSnapshotFromMapId({
        mapId: map.id,
        workspaceId: map.workspaceId,
        loadedMap: captured.inputsByMapId.get(map.id),
      });

      expect(captured.maps[0]!.reads).toEqual([
        {
          datasetId: dataset.id,
          datasetName: "Clinics",
          columnNames: ["lat", "lon", "address_quality"],
          availableColumns: ["lat", "lon", "address_quality"],
        },
      ]);
      expect(getSentSql(runQueryMock).join("\n")).toContain(
        '"address_quality"',
      );
      expect(
        snapshot.layers[0]!.featureCollection.features[0]!.properties,
      ).toMatchObject({ address_quality: "city" });
      expect(getLocatedDatasetsMock).toHaveBeenCalledOnce();
      expect(getMapByIdMock).toHaveBeenCalledOnce();
    });

    it("blocks a page that holds the match column back instead of adding it", async () => {
      const settings: PublishSettings.T = {
        version: 1,
        slices: {
          [dataset.id]: {
            mode: "custom",
            columns: ["lat", "lon"],
            rowFilters: [],
          },
        },
      };

      const maps = await readPublishMaps({ dashboard, visibility: "public" });

      expect(getPublicationBlockers({ maps, settings })).toEqual([
        expect.objectContaining({
          kind: "map_shows_held_back_data",
          reason: "columns",
          columnNames: ["address_quality"],
        }),
      ]);
      expect(settings.slices[dataset.id]).toMatchObject({
        columns: ["lat", "lon"],
      });
    });
  });

  it("plans mapped case-type datasets while the snapshot queries the case-type view", async () => {
    const concept = createConceptPublicationFixture(fixture);
    getMapByIdMock.mockResolvedValue({
      ...map,
      config: { ...map.config, layers: [concept.layer] },
    });
    getConceptAttributesMock.mockResolvedValue(concept.conceptAttributes);
    getMappingsMock.mockResolvedValue(concept.datasetColumnMappings);

    const [planned] = await readPublishMaps({
      dashboard,
      visibility: "public",
    });
    const snapshot = await createMapSnapshotFromMapId({
      mapId: map.id,
      workspaceId: map.workspaceId,
    });

    expect(planned!.reads).toEqual([
      {
        datasetId: dataset.id,
        datasetName: "Clinics",
        columnNames: "unknown",
        availableColumns: ["lat", "lon", "notes"],
      },
    ]);
    expect(getSentSql(runQueryMock).join("\n")).toContain('"notes"');
    expect(getSentSql(runQueryMock).join("\n")).toContain(
      concept.layer.source.dataSource!.id,
    );
    expect(
      snapshot.layers[0]!.featureCollection.features[0]!.properties,
    ).toMatchObject({ notes: "Open" });
  });

  it("reads no maps or metadata for a workspace publish", async () => {
    await expect(
      readPublishMaps({ dashboard, visibility: "workspace" }),
    ).resolves.toEqual([]);
    expect(getMapByIdMock).not.toHaveBeenCalled();
    expect(getDatasetsMock).not.toHaveBeenCalled();
    expect(getMappingsMock).not.toHaveBeenCalled();
  });

  it("returns no map reads when a public page has no maps", async () => {
    await expect(
      readPublishMaps({
        dashboard: { ...dashboard, config: {} },
        visibility: "public",
      }),
    ).resolves.toEqual([]);
    expect(getMapByIdMock).not.toHaveBeenCalled();
  });

  it("stops planning when the map is unavailable", async () => {
    getMapByIdMock.mockResolvedValue(undefined);
    await expect(
      readPublishMaps({ dashboard, visibility: "public" }),
    ).rejects.toThrow("unavailable");
    expect(getDatasetsMock).not.toHaveBeenCalled();
  });

  it("stops planning when the map belongs to another workspace", async () => {
    getMapByIdMock.mockResolvedValue({
      ...map,
      workspaceId: uuid<Workspace.Id>(),
    });
    await expect(
      readPublishMaps({ dashboard, visibility: "public" }),
    ).rejects.toThrow("outside this workspace");
    expect(getDatasetsMock).not.toHaveBeenCalled();
  });

  it("uses the same filter validation for planning and snapshot creation", async () => {
    const config = AvaMapConfigSchema.fromJson({
      ...map.config,
      layers: [
        {
          ...fixture.layer,
          source: {
            ...fixture.layer.source,
            filters: {
              type: "group",
              combinator: "AND",
              rules: [
                {
                  type: "rule",
                  id: "filter",
                  columnName: "region",
                  operator: "=",
                  value: "North",
                },
              ],
            },
          },
        },
      ],
    });
    getMapByIdMock.mockResolvedValue({ ...map, config });
    await expect(
      readPublishMaps({ dashboard, visibility: "public" }),
    ).rejects.toMatchObject({ reason: "filtersNoLongerApply" });
    await expect(
      createMapSnapshotFromMapId({
        mapId: map.id,
        workspaceId: map.workspaceId,
      }),
    ).rejects.toMatchObject({ reason: "filtersNoLongerApply" });
    expect(runQueryMock).not.toHaveBeenCalled();
  });

  it("stops planning when workspace metadata cannot be read", async () => {
    getDatasetsMock.mockRejectedValue(new Error("Metadata unavailable"));
    await expect(
      readPublishMaps({ dashboard, visibility: "public" }),
    ).rejects.toMatchObject({
      name: "MapPublishInputError",
      mapId: map.id,
      mapName: map.name,
      cause: { message: "Metadata unavailable" },
    });
  });
});

await vi.hoisted(async () => {
  await import("./mapPublicationReadTestHelpers");
});
