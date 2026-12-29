import { Model } from "@avandar/models";
import { useEffect, useRef } from "react";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { fetchDatasetRowCount } from "@/views/DataExplorerApp/makeExecutableQueryFromManualQuery/makeExecutableQueryFromManualQuery";
import {
  largeDatasetAutoLimitFromRowCount,
  shouldAutoLimitLargeDataset,
} from "@/views/DataExplorerApp/manualQueryLimit/manualQueryLimit";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types";
import type { Workspace } from "$/models/Workspace/Workspace";

type LatestAutoLimitRefs = {
  onApplyAutoLimitRef: { current: (limit: number) => void };
  queryRef: { current: PartialStructuredQuery };
  rawSqlRef: { current: string | undefined };
};

type ResolveAndApplyAutoLimitParams = {
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  requestId: number;
  syncRequestIdRef: { current: number };
  refs: LatestAutoLimitRefs;
};

function _resolveAndApplyAutoLimit(
  params: ResolveAndApplyAutoLimitParams,
): void {
  void fetchDatasetRowCount({
    datasetId: params.datasetId,
    workspaceId: params.workspaceId,
  })
    .then((rowCount) => {
      if (params.syncRequestIdRef.current !== params.requestId) {
        return;
      }
      if (
        params.refs.rawSqlRef.current !== undefined ||
        !shouldAutoLimitLargeDataset(params.refs.queryRef.current)
      ) {
        return;
      }
      const autoLimit = largeDatasetAutoLimitFromRowCount(rowCount);
      if (autoLimit !== undefined) {
        params.refs.onApplyAutoLimitRef.current(autoLimit);
      }
    })
    .catch(() => {
      // Row count is best-effort; leave limit unset.
    });
}

function useLatestAutoLimitRefs(options: {
  query: PartialStructuredQuery;
  rawSql: string | undefined;
  onApplyAutoLimit: (limit: number) => void;
}): LatestAutoLimitRefs {
  const onApplyAutoLimitRef = useRef(options.onApplyAutoLimit);
  onApplyAutoLimitRef.current = options.onApplyAutoLimit;
  const queryRef = useRef(options.query);
  queryRef.current = options.query;
  const rawSqlRef = useRef(options.rawSql);
  rawSqlRef.current = options.rawSql;
  return { onApplyAutoLimitRef, queryRef, rawSqlRef };
}

/**
 * When the manual query can return unbounded rows from a large dataset,
 * resolves the row count (cached) and passes the automatic LIMIT to
 * `onApplyAutoLimit` to store on the query, so the form and the executed SQL
 * use the same limit.
 */
export function useSyncLargeDatasetAutoLimit(options: {
  query: PartialStructuredQuery;
  /**
   * When a `rawSql` string is present (set by direct SQL edits or
   * LLM-generated SQL) the auto-limit is suppressed: those SQL strings must
   * run verbatim.
   */
  rawSql: string | undefined;
  onApplyAutoLimit: (limit: number) => void;
}): void {
  const { query, rawSql } = options;
  const workspace = useCurrentWorkspace();
  const syncRequestIdRef = useRef(0);
  const refs = useLatestAutoLimitRefs(options);

  const dataSource = query.dataSource;
  const datasetId =
    dataSource !== undefined && Model.isOfModelType(dataSource, "Dataset")
      ? dataSource.id
      : undefined;

  useEffect(
    function syncLargeDatasetAutoLimit() {
      if (
        rawSql !== undefined ||
        datasetId === undefined ||
        !shouldAutoLimitLargeDataset(query)
      ) {
        return;
      }
      const requestId = syncRequestIdRef.current + 1;
      syncRequestIdRef.current = requestId;
      _resolveAndApplyAutoLimit({
        datasetId,
        workspaceId: workspace.id,
        requestId,
        syncRequestIdRef,
        refs,
      });
    },
    // Only the listed fields influence `shouldAutoLimitLargeDataset`; the
    // async callback reads the latest query via `queryRef.current`.
    // oxlint-disable-next-line react/exhaustive-deps
    [
      datasetId,
      query.aggregations,
      query.filters,
      query.having,
      query.limit,
      rawSql,
      workspace.id,
    ],
  );
}
