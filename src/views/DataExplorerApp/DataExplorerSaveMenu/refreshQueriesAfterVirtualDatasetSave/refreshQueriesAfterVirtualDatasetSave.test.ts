import { where } from "@avandar/utils";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { Logger } from "@/utils/Logger";
import { refreshQueriesAfterVirtualDatasetSave } from "@/views/DataExplorerApp/DataExplorerSaveMenu/refreshQueriesAfterVirtualDatasetSave/refreshQueriesAfterVirtualDatasetSave";
import { RAW_SQL_KEY_MARKER } from "@/views/DataExplorerApp/useDataQuery/isWorkspaceRawSqlDataQueryKey";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DATASET_ID = "11111111-1111-4111-8111-111111111111" as Dataset.Id;

/** The key QETL reads a virtual dataset's `raw_sql` under. */
const VIRTUAL_RECORDS_KEY = VirtualDatasetClient.QueryKeys.getAll(
  where("dataset_id", "in", [DATASET_ID]),
);

/** A data query whose SQL ran before the save. */
const DATA_QUERY_KEY = [
  "workspace-auth",
  { dataSource: undefined },
  RAW_SQL_KEY_MARKER,
  `SELECT * FROM "${DATASET_ID}"`,
];

const MAP_LAYER_KEY = ["workspace-1", "mapLayerData", "layer-1"];
const MAP_FEATURE_LIST_KEY = ["mapLayerFeatureList", "workspace-1", "layer-1"];

const UNRELATED_KEY = ["DashboardClient", "getAll"];

function _seedQueryClient(): QueryClient {
  const queryClient = new QueryClient();
  queryClient.setQueryData(VIRTUAL_RECORDS_KEY, [{ rawSql: "SELECT 1" }]);
  queryClient.setQueryData(DATA_QUERY_KEY, { data: [] });
  queryClient.setQueryData(MAP_LAYER_KEY, { type: "rows" });
  queryClient.setQueryData(MAP_FEATURE_LIST_KEY, { rows: [] });
  queryClient.setQueryData(UNRELATED_KEY, []);
  return queryClient;
}

describe("refreshQueriesAfterVirtualDatasetSave", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("removes cached virtual dataset records after a save", async () => {
    const queryClient = _seedQueryClient();

    await refreshQueriesAfterVirtualDatasetSave(queryClient);

    expect(queryClient.getQueryData(VIRTUAL_RECORDS_KEY)).toBeUndefined();
  });

  it("marks every data query stale after a save", async () => {
    const queryClient = _seedQueryClient();

    await refreshQueriesAfterVirtualDatasetSave(queryClient);

    expect(queryClient.getQueryState(DATA_QUERY_KEY)?.isInvalidated).toBe(true);
  });

  it("marks map queries that show dataset rows stale after a save", async () => {
    const queryClient = _seedQueryClient();

    await refreshQueriesAfterVirtualDatasetSave(queryClient);

    expect(queryClient.getQueryState(MAP_LAYER_KEY)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(MAP_FEATURE_LIST_KEY)?.isInvalidated).toBe(
      true,
    );
  });

  it("marks map queries stale before an active data query finishes re-running", async () => {
    const queryClient = _seedQueryClient();
    const rerun = Promise.withResolvers<{ data: never[] }>();
    const queryFn = vi
      .fn()
      .mockResolvedValueOnce({ data: [] })
      .mockReturnValueOnce(rerun.promise);
    const observer = new QueryObserver(queryClient, {
      queryKey: DATA_QUERY_KEY,
      queryFn,
    });
    const unsubscribe = observer.subscribe(() => {});
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().fetchStatus).toBe("idle");
    });

    const refresh = refreshQueriesAfterVirtualDatasetSave(queryClient);
    await vi.waitFor(() => {
      expect(queryFn).toHaveBeenCalledTimes(2);
    });

    expect(queryClient.getQueryState(MAP_LAYER_KEY)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(MAP_FEATURE_LIST_KEY)?.isInvalidated).toBe(
      true,
    );

    rerun.resolve({ data: [] });
    await refresh;
    unsubscribe();
  });

  it("leaves unrelated queries cached", async () => {
    const queryClient = _seedQueryClient();

    await refreshQueriesAfterVirtualDatasetSave(queryClient);

    expect(queryClient.getQueryData(UNRELATED_KEY)).toEqual([]);
    expect(queryClient.getQueryState(UNRELATED_KEY)?.isInvalidated).toBe(false);
  });

  it("logs the error instead of throwing when marking queries stale fails", async () => {
    const queryClient = _seedQueryClient();
    const invalidationError = new Error("invalidation failed");
    vi.spyOn(queryClient, "invalidateQueries").mockRejectedValue(
      invalidationError,
    );
    const loggerErrorSpy = vi
      .spyOn(Logger, "error")
      .mockImplementation(() => {});

    await expect(
      refreshQueriesAfterVirtualDatasetSave(queryClient),
    ).resolves.toBeUndefined();
    expect(loggerErrorSpy).toHaveBeenCalledTimes(1);
    expect(loggerErrorSpy).toHaveBeenCalledWith(
      invalidationError,
      expect.anything(),
    );
  });
});
