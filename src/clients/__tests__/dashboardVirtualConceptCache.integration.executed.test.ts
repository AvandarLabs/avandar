/** Tests public map writes through virtual caches and native concept queries. */

import { createWebLogger } from "@avandar/logger";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { uuid } from "$/lib/uuid";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { createQueryResult } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import * as conceptPlanner from "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { MIMEType } from "@avandar/utils";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { dropDuckDbTableViewAndFile } from "@/clients/DuckDbClient/duckDbTableIntrospection";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { DuckDbClientOperations, RawQueryOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import { createConceptPublicationFixture, createMapPublicationFixture } from "./mapPublication.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { DashboardMutationContext } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

const {
  getMapMock, getSaltMock, getDatasetsMock, getColumnsMock,
  getAttributesMock, getMappingsMock, getVirtualDatasetsMock, resolveMappingsMock,
  runQueryMock, uploadMock, storageFromMock, claimMock, commitMock,
  loadCsvMock, loadParquetMock, getTableNamesMock, getConceptsMock, getSessionMock,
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
    loadParquetMock: vi.fn(), getTableNamesMock: vi.fn(), getConceptsMock: vi.fn(),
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
vi.mock("@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache", async () => {
  const { createInMemoryRelationCache } = await import("@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache");
  return { DexieRelationCache: createInMemoryRelationCache() };
});

// The native runner uses transport doubles around the application clients.
vi.mock("@lingui/core/macro", () => {
  return { msg: (parts: TemplateStringsArray) => { return { id: parts.join("") }; } };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient")).NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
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
  return { DatasetColumnClient: { QueryKeys: { getAll: () => { return ["DatasetColumnClient", "getAll"]; } }, getAll: getColumnsMock, withCache: () => { return {
    withEnsureQueryData: () => { return { getAll: getColumnsMock }; },
    withFetchQuery: () => { return { getAll: getColumnsMock }; },
  }; } } };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: { getAll: getVirtualDatasetsMock, withCache: () => { return {
    withEnsureQueryData: () => { return { getAll: getVirtualDatasetsMock }; },
  }; } } };
});
vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return { CsvFileDatasetClient: { withCache: () => { return {
    withEnsureQueryData: () => { return { getAll: getDatasetsMock }; },
  }; } } };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return { ConceptAttributeClient: { getAll: getAttributesMock, getAllAttributeMappings: resolveMappingsMock } };
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return { DatasetColumnMappingClient: { getAll: getMappingsMock } };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { ensureSpatial: vi.fn().mockResolvedValue(true), runRawQuery: runQueryMock, loadCsv: loadCsvMock, loadParquet: loadParquetMock, getTableOrViewNames: getTableNamesMock } };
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


describe("public map queries through virtual concept caches", () => {
  const primary = createMapPublicationFixture({ name: "Collection A" });
  const secondary = createMapPublicationFixture({ name: "Collection B" });
  const virtual = createMapPublicationFixture({ name: "Collection V" });
  const virtualDataset = { ...virtual.dataset, sourceType: "virtual" as const };
  const concept = createConceptPublicationFixture(primary);
  const conceptId = concept.conceptAttributes[0]!.conceptId;
  const attributes = concept.conceptAttributes.map((attribute) => {
    return { ...attribute, isIdentifier: attribute.name === "lat" };
  });
  const mappingsToSecondary = concept.datasetColumnMappings.map((mapping, index) => {
    return { ...mapping, datasetId: secondary.dataset.id, datasetColumnId: secondary.datasetColumns[index]!.id };
  });
  const virtualSql = `SELECT lat, lon, notes FROM "concept_${conceptId}"`;
  const principal = `w:${virtual.dataset.workspaceId}:${virtual.dataset.ownerId}`;
  const allDatasets = [primary.dataset, secondary.dataset, virtualDataset];
  const allColumns = [...primary.datasetColumns, ...secondary.datasetColumns, ...virtual.datasetColumns];
  const savedMap = {
    ...virtual.map, name: "Collection map", config: { ...virtual.map.config, layers: [{
      ...virtual.layer, name: "Collection locations",
      source: { ...virtual.layer.source, dataSource: virtualDataset },
    }] },
  };
  const { dashboard } = virtual;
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

  beforeEach(async () => {
    vi.clearAllMocks();
    operations.length = 0;
    QueryableRelationColumns.clear();
    await DexieRelationCache.evict(allDatasets.map(({ id }) => { return { kind: "dataset" as const, id }; }), principal);
    getMapMock.mockResolvedValue(savedMap);
    getSaltMock.mockResolvedValue("collection-map-salt");
    getDatasetsMock.mockImplementation(async (filters?: { where?: { id?: { in?: string[] }; dataset_id?: { in?: string[] } } }) => {
      const requested = filters?.where?.id?.in;
      const sourceIds = filters?.where?.dataset_id?.in;
      return sourceIds
        ? sourceIds.map((datasetId) => { return { datasetId }; })
        : allDatasets.filter(({ id }) => { return !requested || requested.includes(id); });
    });
    getColumnsMock.mockImplementation(async (filters?: { where?: { id?: { in?: string[] }; dataset_id?: { in?: string[] } } }) => {
      return allColumns.filter((column) => {
        return (!filters?.where?.id?.in || filters.where.id.in.includes(column.id)) &&
          (!filters?.where?.dataset_id?.in || filters.where.dataset_id.in.includes(column.datasetId));
      });
    });
    getAttributesMock.mockResolvedValue(attributes);
    getMappingsMock.mockResolvedValue(concept.datasetColumnMappings);
    resolveMappingsMock.mockResolvedValue(concept.datasetColumnMappings);
    getVirtualDatasetsMock.mockImplementation(async (filters?: { where?: { dataset_id?: { in?: string[] } } }) => {
      const ids = filters?.where?.dataset_id?.in;
      return !ids || ids.includes(virtual.dataset.id)
        ? [{ datasetId: virtual.dataset.id, rawSql: virtualSql }]
        : [];
    });
    getConceptsMock.mockResolvedValue([{ id: conceptId }]);
    getSessionMock.mockResolvedValue({ user: { id: virtual.dataset.ownerId } });
    getWorkspacesMock.mockResolvedValue([{ id: dashboard.workspaceId }]);
    getIndividualsMock.mockResolvedValue([{ id: uuid(), externalId: "40.0", statusId: "active" }]);
    getStatusesMock.mockResolvedValue([{ id: "active", name: "Active" }]);
    claimMock.mockImplementation(async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
      operations.push("claim");
      return { ...current, snapshotTransitionKind: "publish", snapshotTransitionRevision: "88888888-8888-4888-8888-888888888888" };
    });
    commitMock.mockImplementation(async ({ dashboard: current, updateModel }: { dashboard: Dashboard.T; updateModel: Partial<Dashboard.T> }) => {
      operations.push("commit"); return { ...current, ...updateModel };
    });
    saveSettings.mockImplementation(async (options) => {
      operations.push("save"); return { settings: options.settings, updatedAt: "2026-12-26T00:00:00Z" };
    });
    uploadMock.mockImplementation(async () => { operations.push("upload"); return { error: null }; });
  });
  afterEach(() => { vi.restoreAllMocks(); });

  async function withWarmVirtual(tier: "queryable" | "storage", run: () => Promise<void>): Promise<void> {
    const directory = await mkdtemp(join(tmpdir(), "virtual-concept-cache-"));
    try {
      await withDuckDb(async (connection) => {
        const registeredFiles = new Map<string, string>();
        const parquet = async (rawSql: string): Promise<Blob> => {
          const path = join(directory, `${uuid()}.parquet`);
          await connection.run(`COPY (${rawSql}) TO '${path}' (FORMAT PARQUET)`);
          return new Blob([new Uint8Array(await readFile(path))], { type: MIMEType.APPLICATION_PARQUET });
        };
        const nativeQuery = async (rawSql: string, options?: RawQueryOptions) => {
          const sql = Object.entries(options?.params ?? {}).reduce((query, [key, value]) => {
            return query.replaceAll(`$${key}$`, String(value ?? ""));
          }, rawSql).replace(/read_parquet\("([^"]+)"/g, (match, name: string) => {
            return registeredFiles.has(name) ? `read_parquet('${registeredFiles.get(name)}'` : match;
          });
          if (options?.returnType === "parquet") {
            return await parquet(sql);
          }
          const rows = (await connection.runAndReadAll(sql)).getRowObjects();
          return createQueryResult(rows.map((row): UnknownRow => {
            return Object.fromEntries(Object.entries(row).map(([name, value]) => {
              return [name, typeof value === "bigint" ? Number(value) : value];
            }));
          }));
        };
        const client = createPartialDoubleForTest<DuckDbClientOperations>({
          getDb: async () => { return {
            registerFileHandle: async (name: string, blob: Blob) => {
              const path = join(directory, `${uuid()}.parquet`);
              await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
              registeredFiles.set(name, path);
            },
            dropFile: async (name: string) => { registeredFiles.delete(name); },
          }; },
          connect: async () => { return { query: async (sql: string) => { await connection.run(sql); } }; },
          closeConnection: vi.fn(async () => {}),
          runRawQuery: nativeQuery,
          dropTableViewAndFile: async ({ tableOrViewName, datasetDuckDbLease }: { tableOrViewName: string; datasetDuckDbLease: DatasetDuckDbLease }) => {
            expect(datasetDuckDbLease.datasetIds.has(tableOrViewName)).toBe(true);
            await dropDuckDbTableViewAndFile({
              client, tableOrViewName, datasetDuckDbLease,
              hasView: async (name) => {
                return (await connection.runAndReadAll(`SELECT table_name FROM information_schema.tables WHERE table_name = '${name}' AND table_type = 'VIEW'`)).getRowObjects().length > 0;
              },
              hasTable: async (name) => {
                return (await connection.runAndReadAll(`SELECT table_name FROM information_schema.tables WHERE table_name = '${name}' AND table_type = 'BASE TABLE'`)).getRowObjects().length > 0;
              },
            });
          },
        });
        loadParquetMock.mockImplementation(async (options: Parameters<typeof loadParquetIntoDuckDb>[0]) => {
          operations.push("loadVirtual");
          return await loadParquetIntoDuckDb({ ...options, client });
        });
        getTableNamesMock.mockImplementation(async () => {
          return (await connection.runAndReadAll("SELECT table_name FROM information_schema.tables")).getRowObjects().map((row) => { return row.table_name; });
        });
        await connection.run(`CREATE TABLE "${primary.dataset.id}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'A note' AS notes`);
        await connection.run(`CREATE TABLE "ava_rows_${primary.dataset.id}" AS SELECT *, 0 AS file_row_number FROM "${primary.dataset.id}"`);
        await connection.run(`CREATE TABLE "${secondary.dataset.id}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'B note' AS notes`);
        await connection.run(`CREATE TABLE "ava_rows_${secondary.dataset.id}" AS SELECT *, 0 AS file_row_number FROM "${secondary.dataset.id}"`);
        const cached = await parquet(`SELECT * FROM "${secondary.dataset.id}"`);
        await DexieRelationCache.write({
          identity: { principal, relation: { kind: "dataset", id: virtual.dataset.id }, definition: { kind: "virtual_sql", text: virtualSql }, sourceVersion: undefined },
          columns: "all", payload: cached, staleAt: undefined,
        });
        if (tier === "queryable") {
          await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
            datasetIds: [virtual.dataset.id],
            operation: async (datasetDuckDbLease) => {
              await loadParquetIntoDuckDb({ client, datasetDuckDbLease, tableName: virtual.dataset.id, blob: cached });
            },
          });
        }
        loadCsvMock.mockImplementation(async ({ tableName, fileText, columns, datasetDuckDbLease }: {
          tableName: string; fileText: string; columns: [string, string][]; datasetDuckDbLease: DatasetDuckDbLease;
        }) => {
          expect(datasetDuckDbLease.datasetIds.has(tableName)).toBe(true);
          operations.push("loadSpine");
          const path = join(directory, `${uuid()}.csv`);
          await writeFile(path, fileText);
          const types = columns.map(([name, type]) => { return `'${name}': '${type}'`; }).join(", ");
          await connection.run(`CREATE OR REPLACE TABLE "${tableName}" AS SELECT * FROM read_csv('${path}', header=true, columns={${types}})`);
        });
        runQueryMock.mockImplementation(async (rawSql: string, options?: RawQueryOptions) => {
          operations.push(rawSql.startsWith("CREATE") ? "createConcept" : "query");
          return await nativeQuery(rawSql, options);
        });
        [primary.dataset.id, secondary.dataset.id, ...(tier === "queryable" ? [virtual.dataset.id] : [])].forEach((datasetId) => {
          QueryableRelationColumns.remember({ datasetId, columns: "all", staleAt: undefined });
        });
        await run();
        expect(client.closeConnection).toHaveBeenCalledTimes(tier === "queryable" ? loadParquetMock.mock.calls.length + 1 : loadParquetMock.mock.calls.length);
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  async function publish(): Promise<Dashboard.T> {
    return await publishDashboard({ context, params: {
      dashboardId: dashboard.id, visibility: "public",
      publishSettings: { settings, expectedUpdatedAt: "2026-12-25T00:00:00Z" },
    } });
  }

  describe.each(["queryable", "storage"] as const)("with a warm %s tier", (tier) => {
    it("stops a public publish for the resolved restricted contributor before settings or snapshot writes", async () => {
      resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
      await withWarmVirtual(tier, async () => {
        await expect(publish()).rejects.toMatchObject({ blockers: [{
          kind: "map_shows_held_back_data", mapName: savedMap.name,
          datasetId: secondary.dataset.id, datasetName: "Collection B", reason: "unknown",
        }] });
      });
      expect(resolveMappingsMock).toHaveBeenCalledOnce();
      expect(runQueryMock).not.toHaveBeenCalled();
      expect(loadParquetMock).not.toHaveBeenCalled();
      expect(saveSettings).not.toHaveBeenCalled();
      expect(claimMock).not.toHaveBeenCalled();
      expect(uploadMock).not.toHaveBeenCalled();
    });

    it("publishes the allowed current concept rows through the real relation loader", async () => {
      const planned = vi.spyOn(conceptPlanner, "getConceptRelationPlansFromSql");
      await withWarmVirtual(tier, async () => { await publish(); });
      const snapshot = MapSnapshotJson.fromJson(await uploadMock.mock.calls[0]![1].text());
      expect(snapshot.layers[0]!.featureCollection.features.map((feature) => {
        return { geometry: feature.geometry, properties: feature.properties };
      })).toEqual([{ geometry: { type: "Point", coordinates: [-73, 40] }, properties: { notes: "A note" } }]);
      expect(planned.mock.calls.filter(([options]) => { return options.rawSql === virtualSql; })).toHaveLength(2);
      expect(resolveMappingsMock).toHaveBeenCalledTimes(2);
      expect(loadParquetMock).toHaveBeenCalledTimes(2);
      expect(saveSettings).toHaveBeenCalledExactlyOnceWith({ dashboardId: dashboard.id, settings, expectedUpdatedAt: "2026-12-25T00:00:00Z" });
      expect(operations.slice(-5)).toEqual(["save", "claim", "upload", "reconcile", "commit"]);
    });

    it("serves an ordinary workspace read from the virtual cache", async () => {
      resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
      await withWarmVirtual(tier, async () => {
        const result = await WorkspaceQuerySession.runQuery({ rawSql: `SELECT notes FROM "${virtual.dataset.id}"`, workspaceId: dashboard.workspaceId });
        expect(result.data).toEqual([{ notes: "B note" }]);
      });
      expect(resolveMappingsMock).not.toHaveBeenCalled();
      expect(loadParquetMock).toHaveBeenCalledTimes(tier === "queryable" ? 0 : 1);
      expect(saveSettings).not.toHaveBeenCalled();
      expect(uploadMock).not.toHaveBeenCalled();
    });
  });
});
