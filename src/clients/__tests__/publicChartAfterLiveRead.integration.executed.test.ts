/** Published snapshot reads interleaved with workspace dataset queries. */
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { virtualChartCacheMocks as mocks } from "@/clients/__tests__/dashboardVirtualChartCache.mocks";
import {
  intermediate,
  primary,
  principal,
  resetCurrentSqlFixture,
  root,
  sqlById,
} from "@/clients/__tests__/derivedDatasetCurrentSql.fixtures";
import { withPublicChartNative } from "@/clients/__tests__/publicChartAfterLiveRead.fixtures";
import { LocalPublicDatasetRawDataClient } from "@/clients/datasets/LocalPublicDatasetRawDataClient/LocalPublicDatasetRawDataClient";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { PublicQuerySession } from "@/clients/qetl/PublicQuerySession/PublicQuerySession";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { PublicDatasetParquetStorageClient } from "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { createVirtualConceptNativeClient } from "@/clients/__tests__/createVirtualConceptNativeClient";

await vi.hoisted(async () => {
  await import("@/clients/__tests__/dashboardVirtualChartCache.mocks");
});

let revision: string;
const LIVE_SQL =
  "SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'Live note' AS notes";
const originalHasTable = DuckDbClient.hasTableOrView;
const originalStorage = { ...PublicDatasetParquetStorageClient };
type Native = ReturnType<typeof createVirtualConceptNativeClient>;
let datasetId: Dataset.Id = root.dataset.id;

beforeEach(async () => {
  await resetCurrentSqlFixture();
  revision = crypto.randomUUID();
  await AvaDexie.DB.LocalPublicDataset.clear();
  datasetId = root.dataset.id;
  sqlById.set(
    intermediate.dataset.id,
    `SELECT lat, lon, notes FROM "${primary.dataset.id}"`,
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  Object.assign(DuckDbClient, { hasTableOrView: originalHasTable });
  Object.assign(PublicDatasetParquetStorageClient, {
    listDatasetIdsForDashboard: originalStorage.listDatasetIdsForDashboard,
    downloadDataset: originalStorage.downloadDataset,
  });
});
afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

async function _withNative(
  run: (native: Readonly<Native>) => Promise<void>,
): Promise<void> {
  await withPublicChartNative({ datasetId, run });
}

async function _chart(): Promise<unknown[]> {
  const result = await PublicQuerySession.runQuery({
    rawSql: `SELECT notes FROM "${datasetId}"`,
    dashboardId: root.dashboard.id,
    visibility: "workspace",
    snapshotRevision: revision,
  });
  return result.data;
}

async function _live(
  options: Readonly<{
    columns?: string;
    id?: typeof datasetId;
    rebuild?: boolean;
  }> = {},
): Promise<unknown[]> {
  const { columns = "lat, lon", id = datasetId, rebuild = false } = options;
  const result = await WorkspaceQuerySession.runQuery({
    rawSql: `SELECT ${columns} FROM "${id}"`,
    workspaceId: root.dataset.workspaceId,
    rebuildVirtualDatasets: rebuild,
  });
  return result.data;
}

async function _preload(): Promise<void> {
  await LocalPublicDatasetRawDataClient.loadDatasetsToMemory({
    bucket: "published-private",
    dashboardId: root.dashboard.id,
    datasetIds: [datasetId],
    snapshotRevision: revision,
  });
}

async function _seed(
  options: Readonly<{ native: Native; narrow?: boolean }>,
): Promise<void> {
  await DexieRelationCache.write({
    identity: {
      principal,
      relation: { kind: "dataset", id: primary.dataset.id },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: options.narrow ? ["lat", "lon"] : "all",
    payload: await options.native.parquet(
      options.narrow ? `SELECT lat, lon FROM (${LIVE_SQL})` : LIVE_SQL,
    ),
    staleAt: undefined,
  });
}

it("reads published chart rows on first attempt after a narrow live map read and keeps later live reads live", async () => {
  await _withNative(async () => {
    await _preload();
    expect(await _live()).toEqual([{ lat: 40, lon: -73 }]);
    mocks.loadParquet.mockClear();
    expect(await _chart()).toEqual([{ notes: "Published note" }]);
    expect(
      mocks.loadParquet.mock.calls.filter(([params]) => {
        return params.tableName === datasetId;
      }),
    ).toHaveLength(1);
    expect(await _live({ columns: "lat, lon, notes" })).toEqual([
      { lat: 40, lon: -73, notes: "Live note" },
    ]);
  });
});

it("reads published chart rows after an expired live entry", async () => {
  await _withNative(async () => {
    await _live({ columns: "lat, lon, notes" });
    QueryableRelationColumns.remember({
      datasetId,
      columns: "all",
      staleAt: Date.now() - 1,
    });
    mocks.loadParquet.mockClear();
    expect(await _chart()).toEqual([{ notes: "Published note" }]);
    expect(mocks.loadParquet).toHaveBeenCalledTimes(1);
  });
});

it("reads published chart rows offline after a live map read", async () => {
  await _withNative(async () => {
    await _preload();
    await _chart();
    await _live();
    mocks.online = false;
    vi.mocked(
      PublicDatasetParquetStorageClient.downloadDataset,
    ).mockRejectedValue(new Error("offline"));
    expect(
      await AvaQueryClient.fetchQuery({
        queryKey: ["offline-chart"],
        queryFn: _chart,
      }),
    ).toEqual([{ notes: "Published note" }]);
  });
});

it("reads published chart rows when a live map ran before snapshot preload and keeps later live reads live", async () => {
  await _withNative(async () => {
    expect(await _live()).toEqual([{ lat: 40, lon: -73 }]);
    await _preload();
    expect(await _chart()).toEqual([{ notes: "Published note" }]);
    expect(await _live({ columns: "lat, lon, notes" })).toEqual([
      { lat: 40, lon: -73, notes: "Live note" },
    ]);
  });
});

it("keeps derived dataset rebuilds and reloads on live rows after a published chart read", async () => {
  datasetId = primary.dataset.id;
  await _withNative(async (native) => {
    await _seed({ native, narrow: true });
    await _preload();
    expect(await _live()).toEqual([{ lat: 40, lon: -73 }]);
    expect(await _chart()).toEqual([{ notes: "Published note" }]);
    await _seed({ native });
    expect(
      await _live({
        columns: "notes",
        id: intermediate.dataset.id,
        rebuild: true,
      }),
    ).toEqual([{ notes: "Live note" }]);
    await DuckDbClient.dropTableViewAndFile({
      tableOrViewName: intermediate.dataset.id,
    });
    await DuckDbClient.dropTableViewAndFile({ tableOrViewName: datasetId });
    QueryableRelationColumns.clear();
    expect(
      await _live({ columns: "notes", id: intermediate.dataset.id }),
    ).toEqual([{ notes: "Live note" }]);
  });
});
