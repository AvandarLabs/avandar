/** Current virtual definitions and rows used by chart and map publication. */
import "fake-indexeddb/auto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWebLogger } from "@avandar/logger";
import { where } from "@avandar/utils";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { uuid } from "$/lib/uuid";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import { createVirtualConceptNativeClient } from "./createVirtualConceptNativeClient";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DashboardMutationContext } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { RawQueryOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type { DuckDBConnection } from "@duckdb/node-api";

const mocks = vi.hoisted(() => {
  return {
    datasets: vi.fn(),
    columns: vi.fn(),
    virtualDatasets: vi.fn(),
    virtualDataset: vi.fn(),
    attributes: vi.fn(),
    mappings: vi.fn(),
    resolvedMappings: vi.fn(),
    concepts: vi.fn(),
    individuals: vi.fn(),
    statuses: vi.fn(),
    session: vi.fn(),
    workspaces: vi.fn(),
    map: vi.fn(),
    query: vi.fn(),
    loadParquet: vi.fn(),
    loadCsv: vi.fn(),
    tables: vi.fn(),
    claim: vi.fn(),
    commit: vi.fn(),
    abort: vi.fn(),
    notify: vi.fn(),
    uploadDataset: vi.fn<(options: { datasetId: Dataset.Id; parquetBlob: Blob }) => Promise<void>>(),
    uploadMap: vi.fn<(options: { snapshot: MapSnapshot }) => Promise<void>>(),
    save: vi.fn<DashboardMutationContext["savePublishSettings"]>(),
  };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: mocks.session } };
});
vi.mock("@/clients/WorkspaceClient", () => {
  return { WorkspaceClient: { withCache: () => {
    return { withFetchQuery: () => {
      return { getWorkspacesOfCurrentUser: mocks.workspaces };
    } };
  } } };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return { AvaSupabase: { db: () => { return {}; } } };
});
vi.mock("@lingui/core/macro", () => {
  return { msg: (parts: TemplateStringsArray) => { return { id: parts.join("") }; } };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: mocks.notify };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: {
    getAll: mocks.datasets,
    withCache: () => { return {
      withEnsureQueryData: () => { return { getAll: mocks.datasets }; },
      withFetchQuery: () => { return { getAll: mocks.datasets }; },
    }; },
  } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: {
    getAll: mocks.columns,
    QueryKeys: { getAll: () => { return ["DatasetColumnClient", "getAll"]; } },
    withCache: () => { return {
      withEnsureQueryData: () => { return { getAll: mocks.columns }; },
      withFetchQuery: () => { return { getAll: mocks.columns }; },
    }; },
  } };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", async (importOriginal) => {
  const { VirtualDatasetClient: client } = await importOriginal<typeof import("@/clients/datasets/source-datasets/VirtualDatasetClient")>();
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return { VirtualDatasetClient: withQueryHooks({
    ...client,
    getAll: mocks.virtualDatasets,
    getOne: mocks.virtualDataset,
  }, { queryFns: ["getAll", "getOne"] }) };
});
vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return { CsvFileDatasetClient: { withCache: () => { return {
    withEnsureQueryData: () => { return { getAll: mocks.datasets }; },
  }; } } };
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return { ConceptClient: { withCache: () => { return {
    withEnsureQueryData: () => { return { getAll: mocks.concepts }; },
  }; } } };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return { ConceptAttributeClient: {
    getAll: mocks.attributes,
    getAllAttributeMappings: mocks.resolvedMappings,
  } };
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return { DatasetColumnMappingClient: { getAll: mocks.mappings } };
});
vi.mock("@/clients/ontology/IndividualClient", () => {
  return { IndividualClient: { getAll: mocks.individuals } };
});
vi.mock("@/clients/ontology/ConceptStatusClient", () => {
  return { ConceptStatusClient: { getAll: mocks.statuses } };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  const { NO_DICTIONARY_BINDINGS_CLIENT_MODULE } = await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient");
  return { DictionaryBindingClient: {
    ...NO_DICTIONARY_BINDINGS_CLIENT_MODULE.DictionaryBindingClient,
    getAll: async () => { return []; },
  } };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return { AvaMapClient: { getById: mocks.map, getJitterSalt: async () => { return "map-salt"; } } };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: {
    ensureSpatial: async () => { return true; },
    runRawQuery: mocks.query,
    loadParquet: mocks.loadParquet,
    loadCsv: mocks.loadCsv,
    getTableOrViewNames: mocks.tables,
  } };
});
vi.mock("@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient", () => {
  return { PublicDatasetParquetStorageClient: {
    uploadDataset: mocks.uploadDataset,
    reconcileDatasetsForDashboard: async () => {},
  } };
});
vi.mock("@/clients/storage/PublicMapSnapshotStorageClient/PublicMapSnapshotStorageClient", () => {
  return { PublicMapSnapshotStorageClient: { uploadMapSnapshot: mocks.uploadMap } };
});
vi.mock("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardSnapshotTransitions", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardSnapshotTransitions")>()),
    createTransitionClaim: mocks.claim,
    updateDashboardModelIfUnchanged: mocks.commit,
    abortPublishTransition: mocks.abort,
  };
});

const primary = createMapPublicationFixture({ name: "Collection A" });
const secondary = createMapPublicationFixture({ name: "Collection B" });
const intermediate = createMapPublicationFixture({ name: "Collection V1" });
const root = createMapPublicationFixture({ name: "Collection V2" });
const rootDataset = { ...root.dataset, sourceType: "virtual" as const };
const intermediateDataset = { ...intermediate.dataset, sourceType: "virtual" as const };
const concept = createConceptPublicationFixture(primary);
const conceptId = concept.conceptAttributes[0]!.conceptId;
const conceptSql = `SELECT lat, lon, notes FROM "concept_${conceptId}"`;
const rootSql = `SELECT lat, lon, notes FROM "${intermediate.dataset.id}"`;
const principal = `w:${root.dataset.workspaceId}:${root.dataset.ownerId}`;
const allDatasets = [primary.dataset, secondary.dataset, intermediateDataset, rootDataset];
const allColumns = [primary, secondary, intermediate, root].flatMap((fixture) => {
  return fixture.datasetColumns;
});
const sqlById = new Map<Dataset.Id, string>();
let dashboard: Dashboard.T;
let settings: PublishSettings.T;

type Filters = {
  where?: {
    id?: { in?: readonly string[] };
    dataset_id?: { in?: readonly string[]; eq?: string };
  };
};

type NativeRun = {
  connection: DuckDBConnection;
  directory: string;
};

function _claim(current: Dashboard.T): Dashboard.T {
  return {
    ...current,
    snapshotTransitionKind: "publish",
    snapshotTransitionRevision: "88888888-8888-4888-8888-888888888888",
    snapshotTransitionPriorVisibility: "draft",
  };
}

beforeEach(async () => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  await AvaDexie.DB.RelationCacheEntry.clear();
  await AvaDexie.DB.RelationCachePayload.clear();
  sqlById.clear();
  sqlById.set(root.dataset.id, rootSql);
  sqlById.set(intermediate.dataset.id, conceptSql);
  dashboard = {
    ...root.dashboard,
    config: { content: [{ type: "DataViz", props: {
      id: "notes",
      nlQuery: { rawSql: `SELECT notes FROM "${root.dataset.id}"` },
    } }] },
  };
  settings = { version: 1, slices: {
    [secondary.dataset.id]: { mode: "custom", columns: ["lat", "lon"], rowFilters: [] },
    [root.dataset.id]: { mode: "queried" },
  } };
  mocks.datasets.mockImplementation(async (filters?: Filters) => {
    const sources = filters?.where?.dataset_id?.in;
    return sources
      ? sources.map((datasetId) => { return { datasetId }; })
      : allDatasets.filter(({ id }) => { return !filters?.where?.id?.in || filters.where.id.in.includes(id); });
  });
  mocks.columns.mockImplementation(async (filters?: Filters) => {
    return allColumns.filter((column) => {
      return !filters?.where?.dataset_id?.in || filters.where.dataset_id.in.includes(column.datasetId);
    });
  });
  mocks.virtualDatasets.mockImplementation(async (filters?: Filters) => {
    return [...sqlById].filter(([id]) => {
      return !filters?.where?.dataset_id?.in || filters.where.dataset_id.in.includes(id);
    }).map(([datasetId, rawSql]) => { return { datasetId, rawSql }; });
  });
  mocks.virtualDataset.mockImplementation(async (filters: Filters) => {
    const datasetId = filters.where?.dataset_id?.eq as Dataset.Id;
    return { datasetId, rawSql: sqlById.get(datasetId) };
  });
  mocks.attributes.mockResolvedValue(concept.conceptAttributes.map((attribute) => {
    return { ...attribute, isIdentifier: attribute.name === "lat" };
  }));
  mocks.mappings.mockResolvedValue(concept.datasetColumnMappings);
  mocks.resolvedMappings.mockResolvedValue(concept.datasetColumnMappings);
  mocks.concepts.mockResolvedValue([{ id: conceptId }]);
  mocks.individuals.mockResolvedValue([{ id: uuid(), externalId: "40.0", statusId: "active" }]);
  mocks.statuses.mockResolvedValue([{ id: "active", name: "Active" }]);
  mocks.session.mockResolvedValue({ user: { id: root.dataset.ownerId } });
  mocks.workspaces.mockResolvedValue([{ id: root.dataset.workspaceId }]);
  mocks.map.mockResolvedValue({ ...root.map, config: {
    ...root.map.config,
    layers: [{ ...root.layer, source: { ...root.layer.source, dataSource: rootDataset } }],
  } });
  mocks.claim.mockImplementation(async ({ dashboard: current }: { dashboard: Dashboard.T }) => { return _claim(current); });
  mocks.commit.mockImplementation(async ({ dashboard: current, updateModel }: {
    dashboard: Dashboard.T; updateModel: Partial<Dashboard.T>;
  }) => { return { ...current, ...updateModel }; });
  mocks.save.mockImplementation(async (options) => {
    return { settings: options.settings, updatedAt: "2026-12-26T00:00:00Z" };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

async function _publish(visibility: "public" | "workspace" = "public"): Promise<Dashboard.T> {
  return await publishDashboard({
    context: {
      clientLogger: createWebLogger({ enabled: false }),
      dbClient: AvaSupabase.db(),
      parsers: DashboardParsers,
      getDashboardById: async () => { return dashboard; },
      getPublishSettings: async () => { return { settings, updatedAt: undefined }; },
      savePublishSettings: mocks.save,
      validateDashboardSlug: async () => { return { isValid: true }; },
    },
    params: { dashboardId: dashboard.id, visibility, publishSettings: { settings, expectedUpdatedAt: undefined } },
  });
}

async function _withWarmNative(
  tier: "queryable" | "storage",
  run: (native: Readonly<NativeRun>) => Promise<void>,
): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "virtual-chart-cache-"));
  try {
    await withDuckDb(async (connection) => {
      const { client, parquet, nativeQuery } = createVirtualConceptNativeClient({ connection, directory });
      await Promise.all([primary, secondary].map(async (fixture, index) => {
        await connection.run(`CREATE TABLE "${fixture.dataset.id}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, '${index === 0 ? "A" : "B"} note' AS notes`);
        await connection.run(`CREATE TABLE "ava_rows_${fixture.dataset.id}" AS SELECT *, 0 AS file_row_number FROM "${fixture.dataset.id}"`);
        QueryableRelationColumns.remember({ datasetId: fixture.dataset.id, columns: "all", staleAt: undefined });
      }));
      const staleRows = await parquet(`SELECT * FROM "${secondary.dataset.id}"`);
      await DexieRelationCache.write({
        identity: { principal, relation: { kind: "dataset", id: intermediate.dataset.id },
          definition: { kind: "virtual_sql", text: sqlById.get(intermediate.dataset.id)! }, sourceVersion: undefined },
        columns: "all", payload: staleRows, staleAt: undefined,
      });
      if (tier === "queryable") {
        await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
          datasetIds: [intermediate.dataset.id],
          operation: async (datasetDuckDbLease) => {
            await loadParquetIntoDuckDb({ client, datasetDuckDbLease, tableName: intermediate.dataset.id, blob: staleRows });
          },
        });
        QueryableRelationColumns.remember({
          datasetId: intermediate.dataset.id,
          columns: "all",
          staleAt: undefined,
        });
      }
      mocks.loadParquet.mockImplementation(async (options: Parameters<typeof loadParquetIntoDuckDb>[0]) => {
        return await loadParquetIntoDuckDb({ ...options, client });
      });
      mocks.tables.mockImplementation(async () => {
        return (await connection.runAndReadAll("SELECT table_name FROM information_schema.tables")).getRowObjects().map((row) => { return row.table_name; });
      });
      mocks.query.mockImplementation(async (rawSql: string, options?: RawQueryOptions) => {
        return await nativeQuery(rawSql, options);
      });
      mocks.loadCsv.mockImplementation(async ({ tableName, fileText, columns }: {
        tableName: string; fileText: string; columns: Array<[string, string]>;
      }) => {
        const path = join(directory, `${uuid()}.csv`);
        await writeFile(path, fileText);
        const types = columns.map(([name, type]) => { return `'${name}': '${type}'`; }).join(", ");
        await connection.run(`CREATE OR REPLACE TABLE "${tableName}" AS SELECT * FROM read_csv('${path}', header=true, columns={${types}})`);
      });
      await run({ connection, directory });
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function _uploadedNotes({ connection, directory }: Readonly<NativeRun>): Promise<unknown[]> {
  const upload = mocks.uploadDataset.mock.calls.find(([options]) => { return options.datasetId === root.dataset.id; });
  expect(upload).toBeDefined();
  const path = join(directory, "published.parquet");
  await writeFile(path, new Uint8Array(await upload![0].parquetBlob.arrayBuffer()));
  return (await connection.runAndReadAll(`SELECT notes FROM read_parquet('${path}')`)).getRowObjects().map((row) => { return row.notes; });
}

async function _cacheSqlThenInvalidate({ id, nextSql }: Readonly<{ id: Dataset.Id; nextSql: string }>): Promise<void> {
  const filters = where("dataset_id", "in", [id]);
  const key = VirtualDatasetClient.QueryKeys.getAll(filters);
  const oldSql = sqlById.get(id);
  await VirtualDatasetClient.withCache(AvaQueryClient).withEnsureQueryData().getAll(filters);
  sqlById.set(id, nextSql);
  await AvaQueryClient.invalidateQueries({ queryKey: [VirtualDatasetClient.getClientName()] });
  expect(AvaQueryClient.getQueryState(key)?.isInvalidated).toBe(true);
  expect(AvaQueryClient.getQueryData(key)).toEqual([{ datasetId: id, rawSql: oldSql }]);
  expect(await VirtualDatasetClient.withCache(AvaQueryClient).withEnsureQueryData().getAll(filters)).toEqual([{ datasetId: id, rawSql: oldSql }]);
}

describe.each(["queryable", "storage"] as const)("virtual chart publication with a warm %s tier", (tier) => {
  describe.each(["public", "workspace"] as const)("%s visibility", (visibility) => {
    it.each(["queried", "all_columns"] as const)("publishes current concept rows for a derived %s choice", async (mode) => {
      settings.slices[root.dataset.id] = { mode };
      await _withWarmNative(tier, async (native) => {
        await _publish(visibility);
        expect(await _uploadedNotes(native)).toEqual(["A note"]);
      });
    });

    it("aborts a publish when its live nested concept contributor becomes limited", async () => {
      mocks.claim.mockImplementationOnce(async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
        mocks.resolvedMappings.mockResolvedValue(concept.datasetColumnMappings.map((mapping, index) => {
          return { ...mapping, datasetId: secondary.dataset.id, datasetColumnId: secondary.datasetColumns[index]!.id };
        }));
        return _claim(current);
      });
      await _withWarmNative(tier, async () => {
        await expect(_publish(visibility)).rejects.toMatchObject({
          name: "PublishBlockedError",
          blockers: [{ kind: "derived_dataset_needs_choice", datasetId: root.dataset.id,
            limitedSources: [{ datasetId: secondary.dataset.id }] }],
        });
      });
      expect(mocks.abort).toHaveBeenCalledOnce();
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.commit).not.toHaveBeenCalled();
      expect(mocks.notify).not.toHaveBeenCalled();
    });

    it("publishes a literal projected beside permitted source columns through an outer star", async () => {
      sqlById.set(root.dataset.id, `SELECT lat, lon, 'Label' AS notes FROM "${secondary.dataset.id}"`);
      dashboard = { ...dashboard, config: { content: [{ type: "DataViz", props: {
        id: "notes", nlQuery: { rawSql: `SELECT * FROM "${root.dataset.id}"` },
      } }] } };
      await _withWarmNative(tier, async (native) => {
        await _publish(visibility);
        expect(await _uploadedNotes(native)).toEqual(["Label"]);
      });
    });

    it.each([
      { level: "root", mode: "default" },
      { level: "root", mode: "all_columns" },
      { level: "nested", mode: "default" },
      { level: "nested", mode: "all_columns" },
    ] as const)("publishes the current $level SQL for a derived $mode choice after invalidation", async ({ level, mode }) => {
      if (mode === "default") {
        delete settings.slices[root.dataset.id];
      } else {
        settings.slices[root.dataset.id] = { mode };
      }
      const id = level === "root" ? root.dataset.id : intermediate.dataset.id;
      const nextSql = `SELECT lat, lon, 'Current SQL' AS notes FROM "${primary.dataset.id}"`;
      await _withWarmNative(tier, async (native) => {
        await _cacheSqlThenInvalidate({ id, nextSql });
        await _publish(visibility);
        expect(await _uploadedNotes(native)).toEqual(["Current SQL"]);
      });
    });

    it("blocks a live nested SQL edit that starts reading a held-back column", async () => {
      sqlById.set(intermediate.dataset.id, `SELECT lat, lon, 'Label' AS notes FROM "${secondary.dataset.id}"`);
      mocks.claim.mockImplementationOnce(async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
        await _cacheSqlThenInvalidate({ id: intermediate.dataset.id, nextSql: `SELECT lat, lon, notes FROM "${secondary.dataset.id}"` });
        return _claim(current);
      });
      await _withWarmNative(tier, async () => {
        await expect(_publish(visibility)).rejects.toBeInstanceOf(PublishBlockedError);
      });
      expect(mocks.abort).toHaveBeenCalledOnce();
      expect(mocks.commit).not.toHaveBeenCalled();
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.notify).not.toHaveBeenCalled();
    });
  });

  it.each(["root", "nested"] as const)("publishes current derived map %s SQL after invalidation", async (level) => {
    dashboard = root.dashboard;
    const id = level === "root" ? root.dataset.id : intermediate.dataset.id;
    await _withWarmNative(tier, async () => {
      await _cacheSqlThenInvalidate({ id, nextSql: `SELECT lat, lon, 'Current SQL' AS notes FROM "${primary.dataset.id}"` });
      await _publish();
    });
    expect(mocks.uploadMap.mock.calls[0]![0].snapshot.layers[0]!.featureCollection.features[0]!.properties).toEqual({ notes: "Current SQL" });
  });

  it("serves ordinary workspace rows from the warm relation", async () => {
    await _withWarmNative(tier, async () => {
      const result = await WorkspaceQuerySession.runQuery({ rawSql: `SELECT notes FROM "${intermediate.dataset.id}"`, workspaceId: root.dataset.workspaceId });
      expect(result.data).toEqual([{ notes: "B note" }]);
    });
    expect(mocks.resolvedMappings).not.toHaveBeenCalled();
  });
});
