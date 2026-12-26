import { createWebLogger } from "@avandar/logger";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { uuid } from "$/lib/uuid";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import * as publishPlanner from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { loadPublishMapInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { prepareMapSnapshots } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import * as mapCompiler from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot";
import { createQueryResult } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import * as mapReads from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import { createMapSnapshotFromMapId } from "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import { createMapPublicationFixture } from "./mapPublication.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DashboardMutationContext } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

const {
  getMapMock, getSaltMock, getDatasetsMock, getColumnsMock,
  getAttributesMock, getMappingsMock, getVirtualDatasetsMock,
  runQueryMock, uploadMock, storageFromMock, claimMock, commitMock, operations,
} = vi.hoisted(() => {
  const uploadMock = vi.fn<(path: string, body: Blob) => Promise<{ error: null }>>();
  return {
    getMapMock: vi.fn(),
    getSaltMock: vi.fn(),
    getDatasetsMock: vi.fn(),
    getColumnsMock: vi.fn(),
    getAttributesMock: vi.fn(),
    getMappingsMock: vi.fn(),
    getVirtualDatasetsMock: vi.fn(),
    runQueryMock: vi.fn(),
    uploadMock,
    storageFromMock: vi.fn(() => { return { upload: uploadMock }; }),
    claimMock: vi.fn(),
    commitMock: vi.fn(),
    operations: [] as string[],
  };
});

// Executed queries run without the app's translation macro transform.
vi.mock("@lingui/core/macro", () => {
  return { msg: (parts: TemplateStringsArray) => { return { id: parts.join("") }; } };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return { DictionaryBindingClient: { getAll: vi.fn() } };
});
vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return { LocalDatasetClient: { getById: vi.fn() } };
});
vi.mock("@/clients/datasets/source-datasets/OpenDataDatasetClient", () => {
  return { OpenDataDatasetClient: { getOne: vi.fn() } };
});
vi.mock("@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient", () => {
  return { DatasetParquetStorageClient: { downloadDataset: vi.fn() } };
});
vi.mock("@/clients/storage/OpenDatasetParquetStorageClient/OpenDatasetParquetStorageClient", () => {
  return { OpenDatasetParquetStorageClient: { download: vi.fn() } };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return { AvaSupabase: { db: () => { return { storage: { from: storageFromMock } }; } } };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return { AvaMapClient: { getById: getMapMock, getJitterSalt: getSaltMock } };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAll: getDatasetsMock } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: getColumnsMock } };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: { getAll: getVirtualDatasetsMock } };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return { ConceptAttributeClient: { getAll: getAttributesMock } };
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
vi.mock("@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata", () => {
  return { runStructuredQueryWithMetadata: vi.fn() };
});
vi.mock("@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient", () => {
  return { PublicDatasetParquetStorageClient: {
    reconcileDatasetsForDashboard: vi.fn(async () => { operations.push("reconcile"); }),
  } };
});
vi.mock("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardSnapshotTransitions", async (importOriginal) => {
  return {
    ...await importOriginal<typeof import("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardSnapshotTransitions")>(),
    createTransitionClaim: claimMock,
    updateDashboardModelIfUnchanged: commitMock,
  };
});

describe("captured map publication inputs", () => {
  const fixture = createMapPublicationFixture();
  const { dataset, dashboard } = fixture;
  const columns = fixture.datasetColumns.map(QueryColumn.makeFromDatasetColumn);
  const savedMap: AvaMap.T = {
    ...fixture.map,
    config: {
      ...fixture.map.config,
      view: { ...fixture.map.config.view, zoom: 7.6, center: [-97.5, 33.2] },
      layers: [{
        ...fixture.layer,
        geoBinding: {
          type: "latLngColumns", latitude: columns[0]!.id, longitude: columns[1]!.id,
        },
        popup: { columnIds: [columns[2]!.id], action: undefined },
        source: {
          ...fixture.layer.source,
          sourceColumns: columns,
          queryColumns: columns,
          filters: {
            type: "group", combinator: "AND", rules: [{
              type: "rule", columnId: columns[2]!.id, operator: "=", value: "Open",
            }],
          },
        },
      }],
    },
  };
  const settings: PublishSettings.T = {
    version: 1,
    slices: { [dataset.id]: { mode: "custom", columns: ["lat", "lon", "notes"], rowFilters: [] } },
  };
  const revision = "88888888-8888-4888-8888-888888888888";
  const saveSettings = vi.fn<DashboardMutationContext["savePublishSettings"]>();
  const context: DashboardMutationContext = {
    clientLogger: createWebLogger({ enabled: false }),
    dbClient: AvaSupabase.db(),
    parsers: DashboardParsers,
    getDashboardById: async () => { return dashboard; },
    getPublishSettings: async () => { return { settings, updatedAt: "2026-12-25T00:00:00Z" }; },
    savePublishSettings: saveSettings,
    validateDashboardSlug: async () => { return { isValid: true }; },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    operations.length = 0;
    getMapMock.mockResolvedValue(savedMap);
    getSaltMock.mockResolvedValue("map-salt");
    getDatasetsMock.mockResolvedValue([dataset]);
    getColumnsMock.mockResolvedValue(fixture.datasetColumns);
    getAttributesMock.mockResolvedValue([]);
    getMappingsMock.mockResolvedValue([]);
    getVirtualDatasetsMock.mockResolvedValue([]);
    claimMock.mockImplementation(async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
      operations.push("claim");
      return { ...current, snapshotTransitionKind: "publish", snapshotTransitionRevision: revision };
    });
    commitMock.mockImplementation(async ({ dashboard: current, updateModel }: {
      dashboard: Dashboard.T; updateModel: Partial<Dashboard.T>;
    }) => {
      operations.push("commit");
      return { ...current, ...updateModel };
    });
    saveSettings.mockImplementation(async (options) => {
      operations.push("save");
      return { settings: options.settings, updatedAt: "2026-12-26T00:00:00Z" };
    });
    uploadMock.mockImplementation(async () => {
      operations.push("upload");
      return { error: null };
    });
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it("writes the validated map version when saved config and metadata change before compilation", async () => {
    const nextColumns: DatasetColumn.T[] = [
      ...fixture.datasetColumns.map((column) => {
        return column.name === "notes" ? { ...column, name: "availability" } : column;
      }),
      { ...fixture.datasetColumns[2]!, id: uuid<DatasetColumn.Id>(), name: "details", originalName: "details", columnIdx: 3 },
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
    const planner = vi.spyOn(publishPlanner, "planPublishDatasets").mockImplementation((options) => {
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
      runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
        operations.push("query");
        const rows = (await connection.runAndReadAll(rawSql)).getRowObjects();
        return createQueryResult(rows.map((row): UnknownRow => {
          return Object.fromEntries(Object.entries(row).map(([name, value]) => {
            return [name, typeof value === "bigint" ? Number(value) : value];
          }));
        }));
      });
      await publishDashboard({ context, params: {
        dashboardId: dashboard.id, visibility: "public",
        publishSettings: { settings, expectedUpdatedAt: "2026-12-25T00:00:00Z" },
      } });
    });

    const [path, body] = uploadMock.mock.calls[0]!;
    const snapshot = MapSnapshotJson.fromJson(await body.text());
    expect(snapshot.layers[0]!.featureCollection.features.map((feature) => {
      return { geometry: feature.geometry, properties: feature.properties };
    })).toEqual([{ geometry: { type: "Point", coordinates: [-73, 40] }, properties: { notes: "Open" } }]);
    expect(snapshot.mapName).toBe(savedMap.name);
    expect(snapshot.config.view).toEqual(savedMap.config.view);
    expect(path).toBe(`dashboards/${dashboard.id}/revisions/${revision}/maps/${savedMap.id}.json`);
    expect(storageFromMock).toHaveBeenCalledWith("published");
    expect(uploadMock).toHaveBeenCalledTimes(1);
    expect(planner.mock.calls[0]![0].maps).toEqual([{
      mapId: savedMap.id, name: savedMap.name,
      reads: [{ datasetId: dataset.id, datasetName: dataset.name, columnNames: ["lat", "lon", "notes"] }],
    }]);
    const compiled = compiler.mock.calls[0]![0];
    expect(compiled.mapConfig).toBe(reads.mock.calls[0]![0].config);
    expect(compiled.queryContext.datasetColumns).toBe(fixture.datasetColumns);
    expect(compiled.queryContext.datasets).toBe(await getDatasetsMock.mock.results[0]!.value);
    expect(compiled.queryContext).toMatchObject({
      workspaceId: dashboard.workspaceId,
      zoomBand: 7, simplificationReferenceLatitude: 33.2, jitterSalt: "map-salt",
      datasets: [dataset], datasetColumns: fixture.datasetColumns,
    });
    expect(getMapMock).toHaveBeenCalledTimes(1);
    expect(getColumnsMock).toHaveBeenCalledTimes(1);
    expect(getDatasetsMock).toHaveBeenCalledTimes(1);
    expect(getAttributesMock).toHaveBeenCalledTimes(1);
    expect(getVirtualDatasetsMock).toHaveBeenCalledTimes(1);
    expect(getMappingsMock).toHaveBeenCalledTimes(1);
    expect(getSaltMock).toHaveBeenCalledExactlyOnceWith({ mapId: savedMap.id });
    expect(saveSettings).toHaveBeenCalledExactlyOnceWith({
      dashboardId: dashboard.id, settings, expectedUpdatedAt: "2026-12-25T00:00:00Z",
    });
    expect(commitMock.mock.calls[0]![0].updateModel).not.toHaveProperty("config");
    expect(operations).toEqual(["validate", "query", "query", "save", "claim", "upload", "reconcile", "commit"]);
  });

  it.each([
    "unavailable map", "another workspace", "unavailable mappings",
    "invalid filter", "unreadable salt", "restricted columns",
  ] as const)("stops before settings, claim and upload for %s", async (condition) => {
    if (condition === "unavailable map") {
      getMapMock.mockResolvedValue(undefined);
    } else if (condition === "another workspace") {
      getMapMock.mockResolvedValue({ ...savedMap, workspaceId: uuid<Workspace.Id>() });
    } else if (condition === "unavailable mappings") {
      getMappingsMock.mockRejectedValueOnce(new Error("Mappings unavailable"));
    } else if (condition === "invalid filter") {
      getMapMock.mockResolvedValue({ ...savedMap, config: AvaMapConfigSchema.fromJson({
        ...fixture.map.config,
        layers: [{ ...fixture.layer, source: {
          ...fixture.layer.source,
          filters: { type: "group", combinator: "AND", rules: [{
            type: "rule", id: "availability", columnName: "availability", operator: "=", value: "Open",
          }] },
        } }],
      }) });
    } else if (condition === "unreadable salt") {
      getSaltMock.mockResolvedValue(undefined);
    }
    const selectedSettings: PublishSettings.T = condition === "restricted columns"
      ? { version: 1, slices: { [dataset.id]: { mode: "custom", columns: ["lat", "lon"], rowFilters: [] } } }
      : settings;
    const compiler = vi.spyOn(mapCompiler, "compileMapSnapshot");
    const expectedErrors = {
      "unavailable map": { message: expect.stringContaining("unavailable or outside this workspace") },
      "another workspace": { message: expect.stringContaining("unavailable or outside this workspace") },
      "unavailable mappings": {
        name: "MapPublishInputError",
        mapId: savedMap.id,
        mapName: savedMap.name,
        cause: { message: "Mappings unavailable" },
      },
      "invalid filter": { reason: "filtersNoLongerApply" },
      "unreadable salt": { reason: "cannotEditMap" },
      "restricted columns": { blockers: [{
        kind: "map_shows_held_back_data", mapName: savedMap.name,
        datasetId: dataset.id, datasetName: dataset.name,
        reason: "columns", columnNames: ["notes"],
      }] },
    };

    await expect(publishDashboard({ context, params: {
      dashboardId: dashboard.id,
      visibility: "public",
      publishSettings: { settings: selectedSettings, expectedUpdatedAt: "2026-12-25T00:00:00Z" },
    } })).rejects.toMatchObject(expectedErrors[condition]);

    expect(compiler).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
    expect(commitMock).not.toHaveBeenCalled();
    if (condition !== "unreadable salt") {
      expect(getSaltMock).not.toHaveBeenCalled();
    }
  });

  it.each(["map", "workspace"] as const)("requires captured inputs to match the requested %s", async (scope) => {
    const { inputsByMapId } = await loadPublishMapInputs({ dashboard, visibility: "public" });
    await expect(createMapSnapshotFromMapId({
      mapId: scope === "map" ? uuid<AvaMap.Id>() : savedMap.id,
      workspaceId: scope === "workspace" ? uuid<Workspace.Id>() : dashboard.workspaceId,
      loadedMap: inputsByMapId.get(savedMap.id)!,
    })).rejects.toThrow("unavailable or outside this workspace");
    expect(getMapMock).toHaveBeenCalledTimes(1);
    expect(getSaltMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
  });

  it("requires captured inputs for every configured map", async () => {
    await expect(prepareMapSnapshots({
      dashboard, visibility: "public", inputsByMapId: new Map(),
    })).rejects.toThrow("validated inputs for map");
    expect(getMapMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
  });
});
