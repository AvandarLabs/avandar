import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { ConceptRecordValuesClient } from "@/clients/ontology/ConceptRecordValuesClient/ConceptRecordValuesClient";
import {
  COLUMN_CARDINALITIES_QUERY_KEY,
  COLUMN_DISTINCT_VALUES_QUERY_KEY,
} from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { RAW_SQL_KEY_MARKER } from "@/views/DataExplorerApp/useDataQuery/isWorkspaceRawSqlDataQueryKey";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { Workspace } from "$/models/Workspace/Workspace";

const WORKSPACE_ID = "eeeeeeee-5555-4555-8555-eeeeeeeeeeee" as Workspace.Id;

/** The key of a data query that runs `rawSql`, or a structured query. */
function _makeDataQueryKey(rawSql: string | undefined): readonly unknown[] {
  return [
    { auth: "workspace", workspaceId: WORKSPACE_ID },
    { dataSource: undefined },
    RAW_SQL_KEY_MARKER,
    rawSql,
  ];
}

const DATA_QUERY_KEY = _makeDataQueryKey('SELECT * FROM "x"');
const WRITE_QUERY_KEY = _makeDataQueryKey(
  "INSERT INTO scratch VALUES (1) RETURNING *",
);
const PREVIEW_KEY = [DatasetQueryClient.getClientName(), "getPreviewData", {}];
const RECORD_VALUES_KEY =
  ConceptRecordValuesClient.QueryKeys.getConceptRecordValues({
    workspaceId: WORKSPACE_ID,
    conceptId: "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id,
    externalIds: ["p1"],
  });

describe("invalidateDatasetRowQueries", () => {
  // A record's field values are computed from dataset rows, so a refresh that
  // changed the rows changes what a record page shows.
  it("marks every case type's record values stale", async () => {
    const queryClient = new QueryClient();
    const workspaceId = "eeeeeeee-5555-4555-8555-eeeeeeeeeeee" as Workspace.Id;
    const firstKey = ConceptRecordValuesClient.QueryKeys.getConceptRecordValues(
      {
        workspaceId,
        conceptId: "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id,
        externalIds: ["p1"],
      },
    );
    const secondKey =
      ConceptRecordValuesClient.QueryKeys.getConceptRecordValues({
        workspaceId,
        conceptId: "dddddddd-4444-4444-8444-dddddddddddd" as Concept.Id,
        externalIds: ["p2", "p3"],
      });
    queryClient.setQueryData(firstKey, []);
    queryClient.setQueryData(secondKey, []);

    await invalidateDatasetRowQueries(queryClient);

    expect(queryClient.getQueryState(firstKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(secondKey)?.isInvalidated).toBe(true);
  });

  it("marks columnDistinctValues and columnCardinalities queries stale", async () => {
    const queryClient = new QueryClient();
    const distinctKey = [
      COLUMN_DISTINCT_VALUES_QUERY_KEY,
      "ds-1",
      "facility_type",
      "varchar",
      10,
      "",
      "",
    ];
    const cardinalityKey = [
      COLUMN_CARDINALITIES_QUERY_KEY,
      "ds-1",
      ["facility_type"],
      "",
    ];
    queryClient.setQueryData(distinctKey, {
      values: [],
      totalDistinctCount: 0,
      hasMore: false,
    });
    queryClient.setQueryData(cardinalityKey, { facility_type: 3 });

    await invalidateDatasetRowQueries(queryClient);

    expect(queryClient.getQueryState(distinctKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(cardinalityKey)?.isInvalidated).toBe(true);
  });

  it.each([
    ["data query", DATA_QUERY_KEY],
    ["dataset preview", PREVIEW_KEY],
    ["record values", RECORD_VALUES_KEY],
    ["distinct values", [COLUMN_DISTINCT_VALUES_QUERY_KEY, "ds-1"]],
    ["cardinalities", [COLUMN_CARDINALITIES_QUERY_KEY, "ds-1"]],
  ])(
    "re-runs a first %s request still in flight, ignoring its late answer",
    async (_label, queryKey) => {
      const queryClient = new QueryClient();
      const beforeRefresh = Promise.withResolvers<string>();
      const queryFn = vi
        .fn()
        .mockReturnValueOnce(beforeRefresh.promise)
        .mockResolvedValueOnce("after refresh");
      const observer = new QueryObserver(queryClient, { queryKey, queryFn });
      const unsubscribe = observer.subscribe(() => {});

      const invalidation = invalidateDatasetRowQueries(queryClient);
      beforeRefresh.resolve("before refresh");
      await invalidation;

      expect(queryFn).toHaveBeenCalledTimes(2);
      expect(observer.getCurrentResult()).toMatchObject({
        data: "after refresh",
        fetchStatus: "idle",
      });
      unsubscribe();
    },
  );

  it("keeps an off-screen data query stale when its re-run was still in flight", async () => {
    const queryClient = new QueryClient();
    const rerun = Promise.withResolvers<string>();
    queryClient.setQueryData(DATA_QUERY_KEY, "first rows");
    const observer = new QueryObserver(queryClient, {
      queryKey: DATA_QUERY_KEY,
      queryFn: () => {
        return rerun.promise;
      },
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => {});
    void observer.refetch();
    unsubscribe();

    const invalidation = invalidateDatasetRowQueries(queryClient);
    rerun.resolve("rows read before refresh");
    await invalidation;
    await rerun.promise;

    expect(queryClient.getQueryState(DATA_QUERY_KEY)).toMatchObject({
      data: "first rows",
      isInvalidated: true,
    });
  });

  it("does not run a finished data query again when its SQL writes", async () => {
    const queryClient = new QueryClient();
    const queryFn = vi.fn().mockResolvedValue("inserted");
    const observer = new QueryObserver(queryClient, {
      queryKey: WRITE_QUERY_KEY,
      queryFn,
    });
    const unsubscribe = observer.subscribe(() => {});
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toBe("inserted");
    });

    await invalidateDatasetRowQueries(queryClient);

    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryState(WRITE_QUERY_KEY)?.isInvalidated).toBe(
      false,
    );
    unsubscribe();
  });

  it("does not restart a data query that is still running a write", async () => {
    const queryClient = new QueryClient();
    const firstRun = Promise.withResolvers<string>();
    const queryFn = vi.fn().mockReturnValue(firstRun.promise);
    const observer = new QueryObserver(queryClient, {
      queryKey: WRITE_QUERY_KEY,
      queryFn,
    });
    const unsubscribe = observer.subscribe(() => {});

    const invalidation = invalidateDatasetRowQueries(queryClient);
    firstRun.resolve("inserted");
    await invalidation;

    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toBe("inserted");
    });
    expect(queryFn).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it.each([
    ["structured", undefined],
    ["unanalyzable", "garbage (("],
  ])("marks a data query with %s SQL stale", async (_label, rawSql) => {
    const queryClient = new QueryClient();
    const queryKey = _makeDataQueryKey(rawSql);
    queryClient.setQueryData(queryKey, { data: [] });

    await invalidateDatasetRowQueries(queryClient);

    expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);
  });
});
