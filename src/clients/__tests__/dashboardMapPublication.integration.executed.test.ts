import { describe, expect, it, vi } from "vitest";
import { createConceptPublicationFixture, createMapPublicationFixture } from "./mapPublication.fixtures";
import { uuid } from "$/lib/uuid";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema";
import * as publishPlanner from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { loadPublishMapInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { prepareMapSnapshots } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { PublishSettingsUnreadableError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsUnreadableError";
import * as mapCompiler from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot";
import { createQueryResult } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { createMapSnapshotFromMapId } from "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId";
import * as mapReads from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import {
  getMapMock,
  getSaltMock,
  getDatasetsMock,
  getColumnsMock,
  getAttributesMock,
  getMappingsMock,
  getVirtualDatasetsMock,
  runQueryMock,
  uploadMock,
  storageFromMock,
  claimMock,
  commitMock,
  operations,
} from "./dashboardMapPublicationMocks";
import {
  fixture,
  dataset,
  dashboard,
  savedMap,
  settings,
  revision,
  saveSettings,
  context,
} from "./dashboardMapPublicationTestHelpers";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

describe("captured map publication inputs", () => {
  it.each(["public", "workspace"] as const)("requires a derived chart choice for a limited source in %s publication", async (visibility) => {
    const source = createMapPublicationFixture({ name: "Source records" });
    const root = { ...dataset, sourceType: "virtual" as const };
    const chartDashboard = { ...dashboard, config: { content: [{ type: "DataViz", props: { id: "derived-chart", nlQuery: { rawSql: `SELECT notes FROM "${root.id}"` } } }] } };
    getDatasetsMock.mockImplementation(async (filters?: { where?: { id?: { in?: string[] } } }) => [root, source.dataset].filter((entry) => !filters?.where?.id?.in || filters.where.id.in.includes(entry.id)));
    getColumnsMock.mockResolvedValue([...fixture.datasetColumns, ...source.datasetColumns]);
    getVirtualDatasetsMock.mockResolvedValue([{ datasetId: root.id, rawSql: `SELECT lat, lon, notes FROM "${source.dataset.id}"` }]);
    await expect(publishDashboard({ context: { ...context, getDashboardById: async () => chartDashboard }, params: {
      dashboardId: dashboard.id, visibility,
      publishSettings: { settings: { version: 1, slices: { [source.dataset.id]: { mode: "custom", columns: ["lat", "lon"], rowFilters: [] } } }, expectedUpdatedAt: undefined },
    } })).rejects.toMatchObject({ blockers: [{ kind: "derived_dataset_needs_choice", datasetId: root.id, limitedSources: [{ datasetId: source.dataset.id, datasetName: "Source records" }] }] });
    expect(getMapMock).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("requires canonical UUID keys before map publication preparation", async () => {
    const compiler = vi.spyOn(mapCompiler, "compileMapSnapshot");
    const result = publishDashboard({
      context,
      params: {
        dashboardId: dashboard.id,
        visibility: "public",
        publishSettings: {
          settings: {
            version: 1,
            slices: {
              [dataset.id.toUpperCase()]: {
                mode: "custom",
                columns: ["lat", "lon", "notes"],
                rowFilters: [],
              },
            },
          },
          expectedUpdatedAt: undefined,
        },
      },
    });

    await expect(result).rejects.toBeInstanceOf(PublishSettingsUnreadableError);
    await expect(result).rejects.toMatchObject({ reason: "invalid" });
    expect(compiler).not.toHaveBeenCalled();
    expect(getMapMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("validates every selected map-only column before publication writes", async () => {
    await expect(publishDashboard({ context, params: {
      dashboardId: dashboard.id, visibility: "public", publishSettings: {
        settings: { version: 1, slices: { [dataset.id]: { mode: "custom", columns: ["lat", "lon", "notes", "missing"], rowFilters: [] } } }, expectedUpdatedAt: undefined,
      },
    } })).rejects.toMatchObject({ blockers: [{ kind: "missing_columns", datasetId: dataset.id, columnNames: ["missing"] }] });
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("writes the validated map version when saved config and metadata change before compilation", async () => {
    const nextColumns: DatasetColumn.T[] = [
      ...fixture.datasetColumns.map((column) => {
        return column.name === "notes"
          ? { ...column, name: "availability" }
          : column;
      }),
      {
        ...fixture.datasetColumns[2]!,
        id: uuid<DatasetColumn.Id>(),
        name: "details",
        originalName: "details",
        columnIdx: 3,
      },
    ];
    const nextMap: AvaMap.T = {
      ...savedMap,
      name: "Detailed clinics",
      updatedAt: "2026-12-26T00:00:00Z",
      config: {
        ...savedMap.config,
        view: { ...savedMap.config.view, zoom: 12, center: [-74, 41] },
        layers: [fixture.layer],
      },
    };
    const plan = publishPlanner.planPublishDatasets;
    const planner = vi
      .spyOn(publishPlanner, "planPublishDatasets")
      .mockImplementation((options) => {
        const result = plan(options);
        operations.push("validate");
        getMapMock.mockResolvedValue(nextMap);
        getColumnsMock.mockResolvedValue(nextColumns);
        return result;
      });
    const reads = vi.spyOn(mapReads, "getMapDatasetReads");
    const compiler = vi.spyOn(mapCompiler, "compileMapSnapshot");
    await withDuckDb(async (connection) => {
      await connection.run(`CREATE TABLE "${dataset.id}" AS SELECT * FROM (VALUES
        (40::DOUBLE, -73::DOUBLE, 'Open', 'Open now', 'Appointment required'),
        (41::DOUBLE, -74::DOUBLE, 'Closed', 'Closed now', 'Call first')
      ) t(lat, lon, notes, availability, details)`);
      runQueryMock.mockImplementation(
        async ({ rawSql }: { rawSql: string }) => {
          operations.push("query");
          const rows = (await connection.runAndReadAll(rawSql)).getRowObjects();
          return createQueryResult(
            rows.map((row): UnknownRow => {
              return Object.fromEntries(
                Object.entries(row).map(([name, value]) => {
                  return [
                    name,
                    typeof value === "bigint" ? Number(value) : value,
                  ];
                }),
              );
            }),
          );
        },
      );
      await publishDashboard({
        context,
        params: {
          dashboardId: dashboard.id,
          visibility: "public",
          publishSettings: {
            settings,
            expectedUpdatedAt: "2026-12-25T00:00:00Z",
          },
        },
      });
    });

    const [path, body] = uploadMock.mock.calls[0]!;
    const snapshot = MapSnapshotJson.fromJson(await body.text());
    expect(
      snapshot.layers[0]!.featureCollection.features.map((feature) => {
        return { geometry: feature.geometry, properties: feature.properties };
      }),
    ).toEqual([
      {
        geometry: { type: "Point", coordinates: [-73, 40] },
        properties: { notes: "Open" },
      },
    ]);
    expect(snapshot.mapName).toBe(savedMap.name);
    expect(snapshot.config.view).toEqual(savedMap.config.view);
    expect(path).toBe(
      `dashboards/${dashboard.id}/revisions/${revision}/maps/${savedMap.id}.json`,
    );
    expect(storageFromMock).toHaveBeenCalledWith("published");
    expect(uploadMock).toHaveBeenCalledTimes(1);
    expect(planner.mock.calls[0]![0].maps).toEqual([
      {
        mapId: savedMap.id,
        name: savedMap.name,
        reads: [
          {
            datasetId: dataset.id,
            datasetName: dataset.name,
            columnNames: ["lat", "lon", "notes"],
            availableColumns: ["lat", "lon", "notes"],
          },
        ],
      },
    ]);
    const compiled = compiler.mock.calls[0]![0];
    expect(compiled.mapConfig).toBe(reads.mock.calls[0]![0].config);
    expect(compiled.queryContext.datasetColumns).toBe(fixture.datasetColumns);
    expect(compiled.queryContext.datasets).toBe(
      await getDatasetsMock.mock.results[0]!.value,
    );
    expect(compiled.queryContext).toMatchObject({
      workspaceId: dashboard.workspaceId,
      zoomBand: 7,
      simplificationReferenceLatitude: 33.2,
      jitterSalt: "map-salt",
      datasets: [dataset],
      datasetColumns: fixture.datasetColumns,
    });
    expect(getMapMock).toHaveBeenCalledTimes(1);
    expect(getColumnsMock).toHaveBeenCalledTimes(1);
    expect(getDatasetsMock).toHaveBeenCalledTimes(1);
    expect(getAttributesMock).toHaveBeenCalledTimes(1);
    expect(getVirtualDatasetsMock).toHaveBeenCalledTimes(1);
    expect(getMappingsMock).not.toHaveBeenCalled();
    expect(getSaltMock).toHaveBeenCalledExactlyOnceWith({ mapId: savedMap.id });
    expect(saveSettings).toHaveBeenCalledExactlyOnceWith({
      dashboardId: dashboard.id,
      settings,
      expectedUpdatedAt: "2026-12-25T00:00:00Z",
    });
    expect(commitMock.mock.calls[0]![0].updateModel).not.toHaveProperty(
      "config",
    );
    expect(operations).toEqual([
      "validate",
      "query",
      "query",
      "save",
      "claim",
      "upload",
      "reconcile",
      "commit",
    ]);
  });

  it.each([
    "unavailable map",
    "another workspace",
    "unavailable mappings",
    "invalid filter",
    "unreadable salt",
    "restricted columns",
  ] as const)(
    "stops before settings, claim and upload for %s",
    async (condition) => {
      if (condition === "unavailable map") {
        getMapMock.mockResolvedValue(undefined);
      } else if (condition === "another workspace") {
        getMapMock.mockResolvedValue({
          ...savedMap,
          workspaceId: uuid<Workspace.Id>(),
        });
      } else if (condition === "unavailable mappings") {
        getMappingsMock.mockRejectedValueOnce(new Error("Mappings unavailable"));
        const concept = createConceptPublicationFixture(fixture);
        getAttributesMock.mockResolvedValue(concept.conceptAttributes);
        getMapMock.mockResolvedValue({ ...savedMap, config: { ...savedMap.config, layers: [concept.layer] } });
      } else if (condition === "invalid filter") {
        getMapMock.mockResolvedValue({
          ...savedMap,
          config: AvaMapConfigSchema.fromJson({
            ...fixture.map.config,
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
                        id: "availability",
                        columnName: "availability",
                        operator: "=",
                        value: "Open",
                      },
                    ],
                  },
                },
              },
            ],
          }),
        });
      } else if (condition === "unreadable salt") {
        getSaltMock.mockResolvedValue(undefined);
      }
      const selectedSettings: PublishSettings.T =
        condition === "restricted columns"
          ? {
              version: 1,
              slices: {
                [dataset.id]: {
                  mode: "custom",
                  columns: ["lat", "lon"],
                  rowFilters: [],
                },
              },
            }
          : settings;
      const compiler = vi.spyOn(mapCompiler, "compileMapSnapshot");
      const expectedErrors = {
        "unavailable map": {
          message: expect.stringContaining(
            "unavailable or outside this workspace",
          ),
        },
        "another workspace": {
          message: expect.stringContaining(
            "unavailable or outside this workspace",
          ),
        },
        "unavailable mappings": {
          name: "MapPublishInputError",
          mapId: savedMap.id,
          mapName: savedMap.name,
          cause: { message: "Mappings unavailable" },
        },
        "invalid filter": { reason: "filtersNoLongerApply" },
        "unreadable salt": { reason: "cannotEditMap" },
        "restricted columns": {
          blockers: [
            {
              kind: "map_shows_held_back_data",
              mapName: savedMap.name,
              datasetId: dataset.id,
              datasetName: dataset.name,
              reason: "columns",
              columnNames: ["notes"],
            },
          ],
        },
      };

      await expect(
        publishDashboard({
          context,
          params: {
            dashboardId: dashboard.id,
            visibility: "public",
            publishSettings: {
              settings: selectedSettings,
              expectedUpdatedAt: "2026-12-25T00:00:00Z",
            },
          },
        }),
      ).rejects.toMatchObject(expectedErrors[condition]);

      expect(compiler).not.toHaveBeenCalled();
      expect(runQueryMock).not.toHaveBeenCalled();
      expect(saveSettings).not.toHaveBeenCalled();
      expect(claimMock).not.toHaveBeenCalled();
      expect(uploadMock).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      if (condition !== "unreadable salt") {
        expect(getSaltMock).not.toHaveBeenCalled();
      }
    },
  );

  it.each(["map", "workspace"] as const)(
    "requires captured inputs to match the requested %s",
    async (scope) => {
      const { inputsByMapId } = await loadPublishMapInputs({
        dashboard,
        visibility: "public",
      });
      await expect(
        createMapSnapshotFromMapId({
          mapId: scope === "map" ? uuid<AvaMap.Id>() : savedMap.id,
          workspaceId:
            scope === "workspace"
              ? uuid<Workspace.Id>()
              : dashboard.workspaceId,
          loadedMap: inputsByMapId.get(savedMap.id)!,
        }),
      ).rejects.toThrow("unavailable or outside this workspace");
      expect(getMapMock).toHaveBeenCalledTimes(1);
      expect(getSaltMock).not.toHaveBeenCalled();
      expect(runQueryMock).not.toHaveBeenCalled();
    },
  );

  it("requires captured inputs for every configured map", async () => {
    await expect(
      prepareMapSnapshots({
        dashboard,
        visibility: "public",
        inputsByMapId: new Map(),
      }),
    ).rejects.toThrow("validated inputs for map");
    expect(getMapMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
  });
});

await vi.hoisted(async () => {
  await import("./dashboardMapPublicationMocks");
});
