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
import { isDatasetRowQueryKey } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/isDatasetRowQueryKey";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { Workspace } from "$/models/Workspace/Workspace";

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

  it.each([COLUMN_DISTINCT_VALUES_QUERY_KEY, COLUMN_CARDINALITIES_QUERY_KEY])(
    "re-runs a first %s request still in flight, ignoring its late answer",
    async (queryKeyPrefix) => {
      const queryClient = new QueryClient();
      const queryKey = [queryKeyPrefix, "ds-1"];
      const beforeRefresh = Promise.withResolvers<string>();
      const queryFn = vi
        .fn()
        .mockReturnValueOnce(beforeRefresh.promise)
        .mockResolvedValueOnce("after refresh");
      const observer = new QueryObserver(queryClient, { queryKey, queryFn });
      const unsubscribe = observer.subscribe(() => {});

      await invalidateDatasetRowQueries(queryClient);
      beforeRefresh.resolve("before refresh");
      await beforeRefresh.promise;

      expect(queryFn).toHaveBeenCalledTimes(2);
      expect(observer.getCurrentResult()).toMatchObject({
        data: "after refresh",
        fetchStatus: "idle",
      });
      unsubscribe();
    },
  );

  it("marks exactly the queries that isDatasetRowQueryKey names", async () => {
    const queryClient = new QueryClient();
    const queryKeys = [
      [DatasetQueryClient.getClientName(), "getPreviewData"],
      ["workspace-1", "session", RAW_SQL_KEY_MARKER, "SELECT 1"],
      [ConceptRecordValuesClient.getClientName(), "getConceptRecordValues"],
      [COLUMN_DISTINCT_VALUES_QUERY_KEY, "ds-1"],
      [COLUMN_CARDINALITIES_QUERY_KEY, "ds-1"],
      ["DatasetClient", "getAll"],
      ["workspace-1", "mapLayerData", "layer"],
    ];
    queryKeys.forEach((queryKey) => {
      queryClient.setQueryData(queryKey, []);
    });

    await invalidateDatasetRowQueries(queryClient);

    const marked = queryKeys.filter((queryKey) => {
      return queryClient.getQueryState(queryKey)?.isInvalidated;
    });
    expect(marked).toHaveLength(5);
    expect(queryKeys.filter(isDatasetRowQueryKey)).toEqual(marked);
  });
});
