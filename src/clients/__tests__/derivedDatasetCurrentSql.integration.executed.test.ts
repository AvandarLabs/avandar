/** Derived dataset queries read rows from their defining SQL. */
import "fake-indexeddb/auto";
import { where } from "@avandar/utils";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetVirtualDatasetRecords } from "@/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { clearVirtualDatasetCaches } from "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches";
import { virtualChartCacheMocks as mocks } from "./dashboardVirtualChartCache.mocks";
import {
  allColumns, allDatasets, primary, intermediate, root, other,
  conceptId, conceptSql, rootSql, currentSql, sqlById, principal,
  resetCurrentSqlFixture, withWarmNative as _withWarmNative,
  cacheSqlThenInvalidate as _cacheSqlThenInvalidate,
  readNotes as _readNotes, readAllRows as _readAllRows,
  limitDatasetReads as _limitDatasetReads,
  setRootColumnReplacements as _setRootColumnReplacements,
} from "./derivedDatasetCurrentSql.fixtures";
import type { DatasetFilterShape } from "./createVirtualDatasetReads";
import { createMapPublicationFixture } from "./mapPublication.fixtures";

beforeEach(resetCurrentSqlFixture);
afterEach(() => { vi.restoreAllMocks(); });
afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

describe.each(["queryable", "storage"] as const)(
  "a query that rebuilds derived datasets, with a warm %s tier",
  (tier) => {
    it.each(["root", "nested"] as const)(
      "reads rows built from the current %s SQL and keeps them",
      async (level) => {
        const id = level === "root" ? root.dataset.id : intermediate.dataset.id;
        await _withWarmNative({
          tier,
          run: async () => {
            await _cacheSqlThenInvalidate({ id, nextSql: currentSql });
            expect(await _readNotes()).toEqual(["B note"]);
            await forgetVirtualDatasetRecords(AvaQueryClient);
            expect(await _readNotes({ rebuildVirtualDatasets: true })).toEqual([
              "Current SQL",
            ]);
            expect(await _readNotes()).toEqual(["Current SQL"]);
          },
        });
      },
    );

    it.each(["self", "nested"] as const)(
      "rejects a %s circular dependency and releases its lease",
      async (level) => {
        await _withWarmNative({
          tier,
          run: async () => {
            expect(await _readNotes()).toEqual(["B note"]);
            const id =
              level === "self" ? root.dataset.id : intermediate.dataset.id;
            await _cacheSqlThenInvalidate({
              id,
              nextSql: `SELECT lat, lon, notes FROM "${root.dataset.id}"`,
            });
            await forgetVirtualDatasetRecords(AvaQueryClient);
            const restoreDatasetReads = _limitDatasetReads();
            try {
              await expect(
                _readNotes({ rebuildVirtualDatasets: true }),
              ).rejects.toThrow("circular dependency");
            } finally {
              restoreDatasetReads();
            }
            expect(await _readNotes()).toEqual(["B note"]);
            sqlById.set(root.dataset.id, rootSql);
            sqlById.set(intermediate.dataset.id, conceptSql);
            await forgetVirtualDatasetRecords(AvaQueryClient);
            expect(await _readNotes({ rebuildVirtualDatasets: true })).toEqual([
              "A note",
            ]);
          },
        });
      },
    );

    it.each(["explicit", "asserted"] as const)(
      "keeps every rebuilt column for ordinary reads after an %s query",
      async (mode) => {
        await _withWarmNative({
          tier,
          run: async () => {
            const datasetId = intermediate.dataset.id;
            expect(await _readAllRows(datasetId)).toEqual([
              { lat: 40, lon: -73, notes: "B note" },
            ]);
            expect(
              await _readNotes({
                datasetId,
                rebuildVirtualDatasets: mode === "explicit",
                ...(mode === "asserted"
                  ? { assertQueryRelations: () => {} }
                  : {}),
              }),
            ).toEqual(["A note"]);
            expect(await _readAllRows(datasetId)).toEqual([
              { lat: 40, lon: -73, notes: "A note" },
            ]);
            await mocks.dropTableViewAndFile({ tableOrViewName: datasetId });
            QueryableRelationColumns.forget(datasetId);
            expect(await _readAllRows(datasetId)).toEqual([
              { lat: 40, lon: -73, notes: "A note" },
            ]);
          },
        });
      },
    );

    it.each([true, false])("reads a paused query's current server SQL with availability=%s", async (isAvailable) => {
      await _withWarmNative({ tier, run: async () => {
        const filters = where("dataset_id", "in", [intermediate.dataset.id]);
        await VirtualDatasetClient.withCache(AvaQueryClient).withEnsureQueryData().getAll(filters);
        const key = VirtualDatasetClient.QueryKeys.getAll(filters);
        AvaQueryClient.getQueryCache().find({ queryKey: key, exact: true })!
          .setState({ fetchStatus: "paused" });
        sqlById.set(intermediate.dataset.id, currentSql);
        if (isAvailable) {
          expect(await _readNotes({ rebuildVirtualDatasets: true })).toEqual(["Current SQL"]);
        } else {
          const read = mocks.virtualDatasets.getMockImplementation()!;
          mocks.virtualDatasets.mockImplementation(async (filters?: DatasetFilterShape) => {
            if (filters?.where?.dataset_id?.in?.includes(intermediate.dataset.id)) {
              throw new Error("SQL unavailable");
            }
            return read(filters);
          });
          await expect(_readNotes({ rebuildVirtualDatasets: true })).rejects.toThrow("SQL unavailable");
          expect(mocks.query.mock.calls.filter(([, options]) => options?.returnType === "parquet")).toEqual([]);
        }
      }});
    });

    it("keeps unrelated cached virtual SQL available for offline reads after a rebuild", async () => {
      await _withWarmNative({ tier, run: async () => {
        expect(await _readNotes({ datasetId: other.dataset.id, rebuildVirtualDatasets: true })).toEqual(["A note"]);
        await _readNotes({ rebuildVirtualDatasets: true });
        await mocks.dropTableViewAndFile({ tableOrViewName: other.dataset.id });
        QueryableRelationColumns.forget(other.dataset.id);
        mocks.online = false;
        mocks.virtualDatasets.mockRejectedValue(new Error("offline"));
        expect(await _readNotes({ datasetId: other.dataset.id })).toEqual(["A note"]);
      }});
    });

    it("builds each shared derived dataset once per rebuilding query", async () => {
      const nodes = Array.from({ length: 7 }, (_, index) => {
        return createMapPublicationFixture({ name: `Shared ${index}` });
      });
      allDatasets.push(...nodes.map(({ dataset }) => ({
        ...dataset, sourceType: "virtual" as const,
      })));
      allColumns.push(...nodes.flatMap((node) => node.datasetColumns));
      const [s, a, b, c, d, e, f] = nodes.map((node) => node.dataset.id);
      const statements = [
        `SELECT lat, lon, notes FROM "${primary.dataset.id}"`,
        `SELECT lat, lon, notes FROM "${s}"`,
        `SELECT lat, lon, notes FROM "${s}" WHERE lat > 0`,
        `SELECT x.* FROM "${a}" x JOIN "${b}" y USING (lat)`,
        `SELECT lat, lon, notes FROM "${c}"`,
        `SELECT lat, lon, notes FROM "${c}" WHERE lat > 0`,
        `SELECT x.* FROM "${d}" x JOIN "${e}" y USING (lat)`,
      ];
      nodes.forEach((node, index) => sqlById.set(node.dataset.id, statements[index]!));
      await _withWarmNative({ tier, run: async () => {
        mocks.query.mockClear();
        await _readNotes({ datasetId: f!, rebuildVirtualDatasets: true });
        const builds = () => mocks.query.mock.calls.filter(([, options]) => {
          return options?.returnType === "parquet";
        });
        expect(builds()).toHaveLength(7);
        statements.forEach((sql) => {
          expect(builds().filter(([rawSql]) => rawSql === sql)).toHaveLength(1);
        });
        await _readNotes({ datasetId: f!, rebuildVirtualDatasets: true });
        expect(builds()).toHaveLength(14);
        statements.forEach((sql) => {
          expect(builds().filter(([rawSql]) => rawSql === sql)).toHaveLength(2);
        });
      }});
    });

    it("rebuilds a shared virtual source in separate branches", async () => {
      await _withWarmNative({
        tier,
        run: async () => {
          const result = await WorkspaceQuerySession.runQuery({
            rawSql: `SELECT a.notes FROM "${root.dataset.id}" a JOIN "${intermediate.dataset.id}" b ON a.lat = b.lat`,
            workspaceId: root.dataset.workspaceId,
            rebuildVirtualDatasets: true,
          });
          expect(result.data).toEqual([{ notes: "A note" }]);
        },
      });
    });

    it("applies replacements to the columns in the current SQL", async () => {
      await _withWarmNative({
        tier,
        run: async () => {
          expect(await _readNotes()).toEqual(["B note"]);
          _setRootColumnReplacements();
          await _cacheSqlThenInvalidate({
            id: root.dataset.id,
            nextSql: `SELECT '7' AS lon, notes, 'kept' AS extra FROM "${primary.dataset.id}"`,
          });
          await forgetVirtualDatasetRecords(AvaQueryClient);
          expect(await _readNotes({ rebuildVirtualDatasets: true })).toEqual([
            "Mapped note",
          ]);
          const rows = [
            {
              longitude: 7,
              notes: "Mapped note",
              notes_original: "A note",
              extra: "kept",
            },
          ];
          expect(await _readAllRows(root.dataset.id)).toEqual(rows);
          await mocks.dropTableViewAndFile({
            tableOrViewName: root.dataset.id,
          });
          QueryableRelationColumns.forget(root.dataset.id);
          expect(await _readAllRows(root.dataset.id)).toEqual(rows);
        },
      });
    });
  },
);

it("refreshes dependent virtual datasets across a reload when workspace SQL reads fail", async () => {
  await _withWarmNative({ tier: "queryable", run: async () => {
    expect(await _readNotes()).toEqual(["B note"]);
    await DexieRelationCache.write({
      identity: { principal, relation: { kind: "dataset", id: primary.dataset.id }, definition: undefined, sourceVersion: undefined },
      columns: "all", payload: new Blob(["physical"]), staleAt: undefined,
    });
    sqlById.set(intermediate.dataset.id, currentSql);
    const read = mocks.virtualDatasets.getMockImplementation()!;
    mocks.virtualDatasets.mockImplementation(async (filters) => {
      if (filters?.where?.workspace_id) {
        throw new Error("workspace SQL failed");
      }
      return await read(filters);
    });
    await clearVirtualDatasetCaches({
      queryClient: AvaQueryClient, datasetId: intermediate.dataset.id,
      userId: root.dataset.ownerId, workspaceId: root.dataset.workspaceId,
    });
    mocks.virtualDatasets.mockImplementation(read);
    expect(await _readNotes()).toEqual(["Current SQL"]);
    await mocks.dropTableViewAndFile({ tableOrViewName: root.dataset.id });
    await mocks.dropTableViewAndFile({ tableOrViewName: intermediate.dataset.id });
    QueryableRelationColumns.forget(root.dataset.id);
    QueryableRelationColumns.forget(intermediate.dataset.id);
    AvaQueryClient.clear();
    expect(await _readNotes()).toEqual(["Current SQL"]);
    const entries = await AvaDexie.DB.RelationCacheEntry.toArray();
    expect(entries.some((entry) => entry.tableName === primary.dataset.id && entry.definitionKind === undefined)).toBe(true);
  }});
});

describe.each(["queryable", "storage"] as const)(
  "queries after a derived dataset is saved, with a warm %s tier",
  (tier) => {
    it("reads updated rows from a saved derived dataset over a concept", async () => {
      await _withWarmNative({ tier, run: async () => {
        expect(await _readNotes({ rebuildVirtualDatasets: true })).toEqual(["A note"]);
        sqlById.set(intermediate.dataset.id,
          `SELECT lat, lon, 'Concept updated' AS notes FROM "concept_${conceptId}"`);
        await clearVirtualDatasetCaches({
          queryClient: AvaQueryClient, datasetId: intermediate.dataset.id,
          userId: root.dataset.ownerId, workspaceId: root.dataset.workspaceId,
        });
        expect(await _readNotes()).toEqual(["Concept updated"]);
      }});
    });

    it("reads a derived dataset over a concept after an unrelated virtual save", async () => {
      await _withWarmNative({ tier, run: async () => {
        expect(await _readNotes({ rebuildVirtualDatasets: true })).toEqual(["A note"]);
        await clearVirtualDatasetCaches({
          queryClient: AvaQueryClient, datasetId: other.dataset.id,
          userId: root.dataset.ownerId, workspaceId: root.dataset.workspaceId,
        });
        expect(await _readNotes()).toEqual(["A note"]);
      }});
    });

    it("shows rows built from the saved SQL in the datasets above it", async () => {
      await _withWarmNative({
        tier,
        run: async () => {
          await _cacheSqlThenInvalidate({
            id: intermediate.dataset.id,
            nextSql: currentSql,
          });
          expect(await _readNotes()).toEqual(["B note"]);
          await clearVirtualDatasetCaches({
            queryClient: AvaQueryClient,
            datasetId: intermediate.dataset.id,
            userId: root.dataset.ownerId,
            workspaceId: root.dataset.workspaceId,
          });
          expect(await _readNotes()).toEqual(["Current SQL"]);
        },
      });
    });
  },
);

await vi.hoisted(async () => {
  await import("./dashboardVirtualChartCache.mocks");
});
