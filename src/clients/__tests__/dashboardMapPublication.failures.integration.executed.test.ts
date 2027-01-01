import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema";
import { loadPublishMapInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import { prepareMapSnapshots } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import * as mapCompiler from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot";
import { createMapSnapshotFromMapId } from "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId";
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
  claimMock,
  commitMock,
} from "./dashboardMapPublicationMocks";
import {
  fixture,
  dataset,
  dashboard,
  savedMap,
  settings,
  saveSettings,
  context,
} from "./dashboardMapPublicationTestHelpers";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/** A layer with its own ID, based on the saved map's. */
function _makeLayer(
  overrides: Readonly<Partial<MapLayer.Standard>>,
): MapLayer.Standard {
  return { ...fixture.layer, ...overrides, id: uuid<MapLayer.Id>() };
}

/** Serves a saved query over another one whose sources cannot be told. */
function _mockUntraceableSavedQuery() {
  const savedQuery = createMapPublicationFixture({ name: "Saved query" });
  const source = { ...savedQuery.dataset, sourceType: "virtual" as const };
  const nested = { ...source, id: uuid<Dataset.Id>() };
  getDatasetsMock.mockResolvedValue([dataset, source, nested]);
  getColumnsMock.mockResolvedValue([
    ...fixture.datasetColumns,
    ...savedQuery.datasetColumns,
  ]);
  getVirtualDatasetsMock.mockResolvedValue([
    { datasetId: source.id, rawSql: `SELECT * FROM "${nested.id}"` },
    { datasetId: nested.id, rawSql: "SELECT * FROM query_table(name)" },
  ]);
  return savedQuery;
}

describe("dashboard map publication failures", () => {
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
        getMappingsMock.mockRejectedValueOnce(
          new Error("Mappings unavailable"),
        );
        const concept = createConceptPublicationFixture(fixture);
        getAttributesMock.mockResolvedValue(concept.conceptAttributes);
        getMapMock.mockResolvedValue({
          ...savedMap,
          config: { ...savedMap.config, layers: [concept.layer] },
        });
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

  it.each([
    { limits: "without limits", slices: {} },
    { limits: "with limits", slices: settings.slices },
  ])(
    "names the map and each layer, hidden ones too, whose data cannot be traced $limits",
    async ({ slices }) => {
      const { layer } = _mockUntraceableSavedQuery();
      const ownQueryLayer = _makeLayer({
        name: "Own query",
        source: {
          ...fixture.layer.source,
          nestedSubquery: {
            type: "subquery",
            id: "inner",
            alias: "t",
            sql: "SELECT * FROM districts",
          },
        },
      });
      getMapMock.mockResolvedValue({
        ...savedMap,
        config: {
          ...savedMap.config,
          layers: [
            ...savedMap.config.layers,
            _makeLayer({ ...layer, name: "Shown" }),
            _makeLayer({ ...layer, name: "Hidden", isVisible: false }),
            ownQueryLayer,
          ],
        },
      });

      await expect(
        publishDashboard({
          context,
          params: {
            dashboardId: dashboard.id,
            visibility: "public",
            publishSettings: {
              settings: { version: 1, slices },
              expectedUpdatedAt: undefined,
            },
          },
        }),
      ).rejects.toMatchObject({
        name: "MapPublishDependenciesError",
        mapId: savedMap.id,
        mapName: savedMap.name,
        layerNames: ["Shown", "Hidden", "Own query"],
      });

      expect(claimMock).not.toHaveBeenCalled();
      expect(uploadMock).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
    },
  );

  it("names a hidden layer when only its saved query cannot be traced", async () => {
    const { layer } = _mockUntraceableSavedQuery();
    getMapMock.mockResolvedValue({
      ...savedMap,
      config: {
        ...savedMap.config,
        layers: [
          ...savedMap.config.layers,
          _makeLayer({ ...layer, name: "Hidden", isVisible: false }),
        ],
      },
    });

    await expect(
      loadPublishMapInputs({ dashboard, visibility: "public" }),
    ).rejects.toMatchObject({
      name: "MapPublishDependenciesError",
      layerNames: ["Hidden"],
    });
  });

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
