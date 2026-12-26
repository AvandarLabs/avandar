import { createWebLogger } from "@avandar/logger";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { uuid } from "$/lib/uuid";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import * as publishPlanner from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { createQueryResult } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import * as conceptPlanner from "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql";
import * as conceptLoader from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import { createConceptPublicationFixture, createMapPublicationFixture } from "./mapPublication.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { DashboardMutationContext } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

const {
  getMapMock, getSaltMock, getDatasetsMock, getColumnsMock,
  getAttributesMock, getMappingsMock, getVirtualDatasetsMock, resolveMappingsMock,
  runQueryMock, uploadMock, storageFromMock, claimMock, commitMock,
  loadCsvMock, loadQueryRelationsMock, getConceptsMock, getSessionMock,
  getWorkspacesMock, getIndividualsMock, getStatusesMock, operations,
} = vi.hoisted(() => {
  const uploadMock = vi.fn<(path: string, body: Blob) => Promise<{ error: null }>>();
  return {
    getMapMock: vi.fn(), getSaltMock: vi.fn(), getDatasetsMock: vi.fn(),
    getColumnsMock: vi.fn(), getAttributesMock: vi.fn(), getMappingsMock: vi.fn(),
    getVirtualDatasetsMock: vi.fn(), resolveMappingsMock: vi.fn(),
    runQueryMock: vi.fn(), uploadMock,
    storageFromMock: vi.fn(() => { return { upload: uploadMock }; }),
    claimMock: vi.fn(), commitMock: vi.fn(), loadCsvMock: vi.fn(),
    loadQueryRelationsMock: vi.fn(), getConceptsMock: vi.fn(),
    getSessionMock: vi.fn(), getWorkspacesMock: vi.fn(),
    getIndividualsMock: vi.fn(), getStatusesMock: vi.fn(), operations: [] as string[],
  };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: getSessionMock } };
});
vi.mock("@/clients/WorkspaceClient", () => {
  return { WorkspaceClient: { withCache: () => { return {
    withFetchQuery: () => { return { getWorkspacesOfCurrentUser: getWorkspacesMock }; },
  }; } } };
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return { ConceptClient: { withCache: () => { return {
    withEnsureQueryData: () => { return { getAll: getConceptsMock }; },
  }; } } };
});
vi.mock("@/clients/ontology/IndividualClient", () => {
  return { IndividualClient: { getAll: getIndividualsMock } };
});
vi.mock("@/clients/ontology/ConceptStatusClient", () => {
  return { ConceptStatusClient: { getAll: getStatusesMock } };
});
vi.mock("@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache", () => {
  return { DexieRelationCache: {} };
});
vi.mock("@/clients/qetl/QueryMediator/queryRunnerRelationLoading", () => {
  return { loadQueryRelations: loadQueryRelationsMock };
});

// The native runner uses transport doubles around the application clients.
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
  return { DatasetClient: { getAll: getDatasetsMock, withCache: () => { return {
    withEnsureQueryData: () => { return { getAll: getDatasetsMock }; },
    withFetchQuery: () => { return { getAll: getDatasetsMock }; },
  }; } } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: getColumnsMock } };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: { getAll: getVirtualDatasetsMock } };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return { ConceptAttributeClient: { getAll: getAttributesMock, getAllAttributeMappings: resolveMappingsMock } };
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return { DatasetColumnMappingClient: { getAll: getMappingsMock } };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { ensureSpatial: vi.fn().mockResolvedValue(true), runRawQuery: runQueryMock, loadCsv: loadCsvMock } };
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


describe("concept publication execution plans", () => {
  const primary = createMapPublicationFixture({ name: "Collection A" });
  const secondary = createMapPublicationFixture({ name: "Collection B" });
  const concept = createConceptPublicationFixture(primary);
  const conceptId = concept.conceptAttributes[0]!.conceptId;
  const attributes = concept.conceptAttributes.map((attribute) => {
    return { ...attribute, isIdentifier: attribute.name === "lat" };
  });
  const mappingsToSecondary = concept.datasetColumnMappings.map((mapping, index) => {
    return { ...mapping, datasetId: secondary.dataset.id, datasetColumnId: secondary.datasetColumns[index]!.id };
  });
  const savedMap = {
    ...primary.map,
    name: "Collection map",
    config: { ...primary.map.config, layers: [{
      ...concept.layer,
      name: "Collection locations",
      source: {
        ...concept.layer.source,
        dataSource: { ...concept.layer.source.dataSource!, name: "Collection items" },
      },
    }] },
  };
  const { dashboard } = primary;
  const settings: PublishSettings.T = { version: 1, slices: {
    [secondary.dataset.id]: { mode: "custom", columns: ["lat", "lon"], rowFilters: [] },
  } };
  const saveSettings = vi.fn<DashboardMutationContext["savePublishSettings"]>();
  const context: DashboardMutationContext = {
    clientLogger: createWebLogger({ enabled: false }),
    dbClient: AvaSupabase.db(), parsers: DashboardParsers,
    getDashboardById: async () => { return dashboard; },
    getPublishSettings: async () => { return { settings, updatedAt: undefined }; },
    savePublishSettings: saveSettings,
    validateDashboardSlug: async () => { return { isValid: true }; },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    operations.length = 0;
    getMapMock.mockResolvedValue(savedMap);
    getSaltMock.mockResolvedValue("collection-map-salt");
    getDatasetsMock.mockResolvedValue([primary.dataset, secondary.dataset]);
    getColumnsMock.mockResolvedValue([...primary.datasetColumns, ...secondary.datasetColumns]);
    getAttributesMock.mockResolvedValue(attributes);
    getMappingsMock.mockResolvedValue(concept.datasetColumnMappings);
    resolveMappingsMock.mockResolvedValue(concept.datasetColumnMappings);
    getVirtualDatasetsMock.mockResolvedValue([]);
    getConceptsMock.mockResolvedValue([{ id: conceptId }]);
    getSessionMock.mockResolvedValue({ user: { id: primary.dataset.ownerId } });
    getWorkspacesMock.mockResolvedValue([{ id: dashboard.workspaceId }]);
    getIndividualsMock.mockResolvedValue([{ id: uuid(), externalId: "40.0", statusId: "active" }]);
    getStatusesMock.mockResolvedValue([{ id: "active", name: "Active" }]);
    loadQueryRelationsMock.mockImplementation(async () => { operations.push("loadDatasets"); });
    claimMock.mockImplementation(async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
      operations.push("claim");
      return { ...current, snapshotTransitionKind: "publish", snapshotTransitionRevision: "88888888-8888-4888-8888-888888888888" };
    });
    commitMock.mockImplementation(async ({ dashboard: current, updateModel }: {
      dashboard: Dashboard.T; updateModel: Partial<Dashboard.T>;
    }) => { operations.push("commit"); return { ...current, ...updateModel }; });
    saveSettings.mockImplementation(async (options) => {
      operations.push("save");
      return { settings: options.settings, updatedAt: "2026-12-26T00:00:00Z" };
    });
    uploadMock.mockImplementation(async () => { operations.push("upload"); return { error: null }; });
  });
  afterEach(() => { vi.restoreAllMocks(); });

  async function withSources(run: () => Promise<void>): Promise<void> {
    const directory = await mkdtemp(join(tmpdir(), "concept-publication-"));
    try {
      await withDuckDb(async (connection) => {
        await connection.run(`CREATE TABLE "ava_rows_${primary.dataset.id}" AS
          SELECT 0 AS file_row_number, 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'A note' AS notes`);
        await connection.run(`CREATE TABLE "ava_rows_${secondary.dataset.id}" AS
          SELECT 0 AS file_row_number, 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'B note' AS notes`);
        loadCsvMock.mockImplementation(async ({ tableName, fileText, columns }: {
          tableName: string; fileText: string; columns: [string, string][];
        }) => {
          operations.push("loadSpine");
          const path = join(directory, "spine.csv");
          await writeFile(path, fileText);
          const columnTypes = columns.map(([name, type]) => { return `'${name}': '${type}'`; }).join(", ");
          await connection.run(`CREATE OR REPLACE TABLE "${tableName}" AS
            SELECT * FROM read_csv('${path}', header=true, columns={${columnTypes}})`);
        });
        runQueryMock.mockImplementation(async (rawSql: string) => {
          operations.push(rawSql.startsWith("CREATE") ? "createView" : "query");
          const rows = (await connection.runAndReadAll(rawSql)).getRowObjects();
          return createQueryResult(rows.map((row): UnknownRow => {
            return Object.fromEntries(Object.entries(row).map(([name, value]) => {
              return [name, typeof value === "bigint" ? Number(value) : value];
            }));
          }));
        });
        await run();
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  async function publish(selectedSettings: PublishSettings.T = settings): Promise<Dashboard.T> {
    return publishDashboard({ context, params: {
      dashboardId: dashboard.id, visibility: "public",
      publishSettings: { settings: selectedSettings, expectedUpdatedAt: "2026-12-25T00:00:00Z" },
    } });
  }

  it("writes the allowed concept relation built from resolved mappings", async () => {
    const resolved = vi.spyOn(conceptPlanner, "getConceptRelationPlansFromSql");
    const loaded = vi.spyOn(conceptLoader, "loadConceptRelations");
    await withSources(async () => { await publish(); });
    const snapshot = MapSnapshotJson.fromJson(await uploadMock.mock.calls[0]![1].text());
    expect(snapshot.layers[0]!.featureCollection.features.map((feature) => {
      return { geometry: feature.geometry, properties: feature.properties };
    })).toEqual([{ geometry: { type: "Point", coordinates: [-73, 40] }, properties: { notes: "A note" } }]);
    expect(loaded.mock.calls[0]![0].conceptRelations).toBe(await resolved.mock.results[0]!.value);
    expect(resolveMappingsMock).toHaveBeenCalledTimes(2);
    expect(getMapMock).toHaveBeenCalledTimes(1);
    expect(saveSettings).toHaveBeenCalledExactlyOnceWith({
      dashboardId: dashboard.id, settings, expectedUpdatedAt: "2026-12-25T00:00:00Z",
    });
    expect(operations).toEqual([
      "loadDatasets", "loadSpine", "createView", "query",
      "loadDatasets", "loadSpine", "createView", "query",
      "save", "claim", "upload", "reconcile", "commit",
    ]);
  });

  it("stops before querying when execution resolves a limited same-workspace contributor", async () => {
    const plan = publishPlanner.planPublishDatasets;
    vi.spyOn(publishPlanner, "planPublishDatasets").mockImplementationOnce((options) => {
      const result = plan(options);
      expect(result.blockers).toEqual([]);
      resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
      return result;
    });
    await withSources(async () => {
      await expect(publish()).rejects.toMatchObject({ blockers: [{
        kind: "map_shows_held_back_data", mapName: savedMap.name,
        datasetId: secondary.dataset.id, datasetName: "Collection B", reason: "unknown",
      }] });
    });
    expect(resolveMappingsMock).toHaveBeenCalledOnce();
    expect(getMapMock).toHaveBeenCalledOnce();
    expect(loadQueryRelationsMock).not.toHaveBeenCalled();
    expect(loadCsvMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("stops before querying when a resolved mapping column is unavailable", async () => {
    resolveMappingsMock.mockResolvedValue(concept.datasetColumnMappings.map((mapping) => {
      return { ...mapping, datasetColumnId: uuid<DatasetColumn.Id>() };
    }));
    await expect(publish()).rejects.toThrow("does not exist");
    expect(resolveMappingsMock).toHaveBeenCalledOnce();
    expect(loadQueryRelationsMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("allows a mapping change to a whole dataset when another dataset is limited", async () => {
    const plan = publishPlanner.planPublishDatasets;
    vi.spyOn(publishPlanner, "planPublishDatasets").mockImplementationOnce((options) => {
      const result = plan(options);
      resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
      return result;
    });
    const unrelatedId = uuid<Dataset.Id>();
    await withSources(async () => {
      await publish({ version: 1, slices: {
        [secondary.dataset.id]: { mode: "all_columns" },
        [unrelatedId]: { mode: "custom", columns: ["label"], rowFilters: [] },
      } });
    });
    const snapshot = MapSnapshotJson.fromJson(await uploadMock.mock.calls[0]![1].text());
    expect(snapshot.layers[0]!.featureCollection.features[0]!.properties).toEqual({ notes: "B note" });
    expect(resolveMappingsMock).toHaveBeenCalledTimes(2);
    expect(getMapMock).toHaveBeenCalledOnce();
  });

  it("validates the row query when mappings change after the point audit", async () => {
    resolveMappingsMock.mockResolvedValueOnce(concept.datasetColumnMappings)
      .mockResolvedValue(mappingsToSecondary);
    await withSources(async () => {
      await expect(publish()).rejects.toMatchObject({ blockers: [{
        kind: "map_shows_held_back_data", mapName: savedMap.name,
        datasetId: secondary.dataset.id, datasetName: "Collection B", reason: "unknown",
      }] });
    });
    expect(resolveMappingsMock).toHaveBeenCalledTimes(2);
    expect(loadQueryRelationsMock).toHaveBeenCalledOnce();
    expect(runQueryMock.mock.calls.filter(([rawSql]) => {
      return !rawSql.startsWith("CREATE");
    })).toHaveLength(1);
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("keeps a publication assertion out of following workspace queries", async () => {
    resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
    await withSources(async () => {
      await expect(publish()).rejects.toMatchObject({ name: "PublishBlockedError" });
      expect(runQueryMock).not.toHaveBeenCalled();
      const result = await WorkspaceQuerySession.runQuery({
        rawSql: `SELECT notes FROM "concept_${conceptId}"`, workspaceId: dashboard.workspaceId,
      });
      expect(result.data).toEqual([{ notes: "B note" }]);
    });
    expect(saveSettings).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("executes the validated relation when mappings change after resolution", async () => {
    const loaded = vi.spyOn(conceptLoader, "loadConceptRelations");
    const assertConceptRelations = vi.fn((plans: readonly ConceptRelationPlan[]) => {
      expect(plans[0]!.contributingDatasetIds).toEqual([primary.dataset.id]);
      resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
    });
    await withSources(async () => {
      const result = await WorkspaceQuerySession.runQuery({
        rawSql: `SELECT notes FROM "concept_${conceptId}"`,
        workspaceId: dashboard.workspaceId, assertConceptRelations,
      });
      expect(result.data).toEqual([{ notes: "A note" }]);
    });
    expect(assertConceptRelations).toHaveBeenCalledOnce();
    expect(resolveMappingsMock).toHaveBeenCalledOnce();
    expect(loaded.mock.calls[0]![0].conceptRelations).toBe(assertConceptRelations.mock.calls[0]![0]);
  });

  it.each(["membership", "concept", "contributor"] as const)("requires workspace authorization for the %s", async (scope) => {
    if (scope === "membership") {
      getWorkspacesMock.mockResolvedValue([]);
    } else if (scope === "concept") {
      getConceptsMock.mockResolvedValue([]);
    } else {
      getDatasetsMock.mockResolvedValue([primary.dataset]);
      resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
    }
    await expect(publish()).rejects.toMatchObject({
      name: scope === "membership" ? "WorkspaceMembershipDeniedError" : "ConceptRelationDeniedError",
    });
    expect(loadQueryRelationsMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });
});
