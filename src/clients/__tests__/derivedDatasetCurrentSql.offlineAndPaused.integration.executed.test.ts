/** Offline and paused-query reads for derived dataset current SQL. */
import "fake-indexeddb/auto";
import { where } from "@avandar/utils";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { clearVirtualDatasetCaches } from "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches";
import { virtualChartCacheMocks as mocks } from "./dashboardVirtualChartCache.mocks";
import {
  conceptSql,
  currentSql,
  intermediate,
  primary,
  readNotes as _readNotes,
  resetCurrentSqlFixture,
  root,
  sqlById,
  withWarmNative as _withWarmNative,
} from "./derivedDatasetCurrentSql.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

await vi.hoisted(async () => {
  await import("./dashboardVirtualChartCache.mocks");
});

beforeEach(resetCurrentSqlFixture);
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

async function _dropQueryable(datasetId: Dataset.Id): Promise<void> {
  await mocks.dropTableViewAndFile({ tableOrViewName: datasetId });
  QueryableRelationColumns.forget(datasetId);
}

function _clearVirtualCaches(datasetId: Dataset.Id): Promise<void> {
  return clearVirtualDatasetCaches({
    queryClient: AvaQueryClient,
    datasetId,
    userId: root.dataset.ownerId,
    workspaceId: root.dataset.workspaceId,
  });
}

it.each(["virtual", "physical"] as const)(
  "reopens a rebuilt virtual and %s join offline from persisted rows",
  async (sourceType) => {
    await _withWarmNative({
      tier: "queryable",
      run: async () => {
        AvaQueryClient.clear();
        const joinedId =
          sourceType === "virtual"
            ? intermediate.dataset.id
            : primary.dataset.id;
        const query = {
          rawSql: `SELECT a.notes FROM "${root.dataset.id}" a JOIN "${joinedId}" b ON a.lat = b.lat`,
          workspaceId: root.dataset.workspaceId,
        };
        expect(
          (
            await WorkspaceQuerySession.runQuery({
              ...query,
              rebuildVirtualDatasets: true,
            })
          ).data,
        ).toEqual([{ notes: "A note" }]);
        await _dropQueryable(root.dataset.id);
        if (sourceType === "virtual") {
          await _dropQueryable(intermediate.dataset.id);
        }
        mocks.online = false;
        mocks.virtualDatasets.mockRejectedValue(new Error("offline"));
        mocks.query.mockClear();
        expect((await WorkspaceQuerySession.runQuery(query)).data).toEqual([
          { notes: "A note" },
        ]);
        expect(
          mocks.query.mock.calls.filter(([, options]) => {
            return options?.returnType === "parquet";
          }),
        ).toEqual([]);
      },
    });
  },
);

it("reads updated rows on an ordinary query after saving with a paused SQL entry", async () => {
  await _withWarmNative({
    tier: "queryable",
    run: async () => {
      const key = VirtualDatasetClient.QueryKeys.getAll(
        where("dataset_id", "in", [intermediate.dataset.id]),
      );
      AvaQueryClient.setQueryData(key, [
        { datasetId: intermediate.dataset.id, rawSql: conceptSql },
      ]);
      AvaQueryClient.getQueryCache()
        .find({ queryKey: key, exact: true })!
        .setState({ fetchStatus: "paused" });
      sqlById.set(intermediate.dataset.id, currentSql);
      await _clearVirtualCaches(intermediate.dataset.id);
      expect(await _readNotes()).toEqual(["Current SQL"]);
      await _dropQueryable(root.dataset.id);
      await _dropQueryable(intermediate.dataset.id);
      expect(await _readNotes()).toEqual(["Current SQL"]);
    },
  });
});
