import { Model } from "@avandar/models";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { buildDataSourceCommitOptions } from "@/views/DataExplorerApp/makeExecutableQueryFromManualQuery/makeExecutableQueryFromManualQuery";
import { shouldAutoLimitLargeDataset } from "@/views/DataExplorerApp/manualQueryLimit/manualQueryLimit";
import { LARGE_DATASET_LIMIT_HINT_VISIBLE_MS } from "@/views/DataExplorerApp/QueryForm/ManualQueryLargeDatasetLimitHint/ManualQueryLargeDatasetLimitHint";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource.types";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types";
import type { Workspace } from "$/models/workspaces/Workspace/Workspace";
import type { ManualQueryFormHandlers } from "@/views/DataExplorerApp/QueryForm/ManualQueryForm/ManualQueryForm";

type Result = {
  onDataSourceChange: (dataSource: QueryDataSource | null) => void;
  isLargeDatasetLimitHintVisible: boolean;
  dismissLargeDatasetLimitHint: () => void;
};

function useLargeDatasetLimitHint(): {
  isVisible: boolean;
  show: () => void;
  hide: () => void;
} {
  const [isVisible, setIsVisible] = useState(false);
  const hintTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHintTimeout = useCallback(() => {
    if (hintTimeoutRef.current !== null) {
      clearTimeout(hintTimeoutRef.current);
      hintTimeoutRef.current = null;
    }
  }, []);

  useEffect(
    function clearHintTimeoutOnUnmount() {
      return () => {
        clearHintTimeout();
      };
    },
    [clearHintTimeout],
  );

  const hide = useCallback(() => {
    clearHintTimeout();
    setIsVisible(false);
  }, [clearHintTimeout]);

  const show = useCallback(() => {
    clearHintTimeout();
    setIsVisible(true);
    hintTimeoutRef.current = setTimeout(() => {
      setIsVisible(false);
      hintTimeoutRef.current = null;
    }, LARGE_DATASET_LIMIT_HINT_VISIBLE_MS);
  }, [clearHintTimeout]);

  return { isVisible, show, hide };
}

function _shouldCheckDatasetRowCount(
  dataSource: QueryDataSource | undefined,
  query: PartialStructuredQuery,
): dataSource is QueryDataSource {
  return (
    dataSource !== undefined &&
    Model.isOfModelType(dataSource, "Dataset") &&
    shouldAutoLimitLargeDataset(query)
  );
}

function _commitDataSourceWithRowCount(params: {
  dataSource: QueryDataSource;
  query: PartialStructuredQuery;
  workspaceId: Workspace.Id;
  requestId: number;
  applyRequestIdRef: { current: number };
  handlers: ManualQueryFormHandlers;
  showHint: () => void;
}): void {
  void buildDataSourceCommitOptions({
    dataSource: params.dataSource,
    query: params.query,
    workspaceId: params.workspaceId,
  })
    .then((commitOptions) => {
      if (params.applyRequestIdRef.current !== params.requestId) {
        return;
      }
      params.handlers.onSetDataSource(params.dataSource, commitOptions);
      if (commitOptions?.limit !== undefined) {
        params.showHint();
      }
    })
    .catch(() => {
      if (params.applyRequestIdRef.current !== params.requestId) {
        return;
      }
      // Row count is best-effort; commit the source without auto-limit.
      params.handlers.onSetDataSource(params.dataSource);
    });
}

/**
 * Wraps manual-form data source changes: resolves row count before committing
 * the data source when a large-dataset auto LIMIT may apply, then applies
 * source and limit in one update so the first query is bounded.
 */
export function useManualQueryDataSourceChange(opts: {
  query: PartialStructuredQuery;
  handlers: ManualQueryFormHandlers;
}): Result {
  const { query, handlers } = opts;
  const workspace = useCurrentWorkspace();
  const limitHint = useLargeDatasetLimitHint();
  const applyRequestIdRef = useRef(0);

  useEffect(function invalidatePendingRequestsOnUnmount() {
    return () => {
      // Invalidate any in-flight row-count resolution so its `.then` /
      // `.catch` bails instead of committing / setting state after unmount.
      applyRequestIdRef.current += 1;
    };
  }, []);

  const onDataSourceChange = useCallback(
    (dataSource: QueryDataSource | null) => {
      const requestId = applyRequestIdRef.current + 1;
      applyRequestIdRef.current = requestId;
      limitHint.hide();

      const nextDataSource = dataSource ?? undefined;
      if (!_shouldCheckDatasetRowCount(nextDataSource, query)) {
        handlers.onSetDataSource(nextDataSource);
        return;
      }

      _commitDataSourceWithRowCount({
        dataSource: nextDataSource,
        query,
        workspaceId: workspace.id,
        requestId,
        applyRequestIdRef,
        handlers,
        showHint: limitHint.show,
      });
    },
    [handlers, limitHint, query, workspace.id],
  );

  return {
    onDataSourceChange,
    isLargeDatasetLimitHintVisible: limitHint.isVisible,
    dismissLargeDatasetLimitHint: limitHint.hide,
  };
}
