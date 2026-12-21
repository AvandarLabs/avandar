import { makeObject, prop } from "@avandar/utils";
import { useCallback, useState } from "react";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { useSqlToStructuredQuery } from "@/views/DataExplorerApp/QueryForm/useSqlToStructuredQuery";
import type { QueryAggregationType } from "$/models/queries/QueryAggregationType/QueryAggregationType";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types";
import type { ManualQueryFormHandlers } from "@/views/DataExplorerApp/QueryForm/ManualQueryForm/ManualQueryForm";
import type { Dispatch, SetStateAction } from "react";

/** Public type for dashboard manual query state. */
export type DashboardManualQueryState = {
  query: StructuredQuery.Partial;
  isStructuredQueryInSync: boolean;
  sqlSyncWarnings: readonly SqlFailedMappingReason[];
  /** Whether the SQL parser is ready (dataset metadata loaded). */
  isParserReady: boolean;
  handlers: ManualQueryFormHandlers;
};

type ParseSqlFn = ReturnType<typeof useSqlToStructuredQuery>["parseSql"];
type SqlMappingResult = ReturnType<ParseSqlFn>;

type SyncedSqlMappingState = {
  rawSql: string;
  isReady: boolean;
  parseSql: ParseSqlFn;
  mapping: SqlMappingResult;
};

type SyncedSqlMapping = {
  sqlMapping: SqlMappingResult;
  isReady: boolean;
  parseSql: ParseSqlFn;
  setPreviousSqlMappingState: Dispatch<SetStateAction<SyncedSqlMappingState>>;
};

function _parseSqlOrEmpty(options: {
  rawSql: string;
  isReady: boolean;
  parseSql: ParseSqlFn;
  previousQuery?: StructuredQuery.Partial;
}): SqlMappingResult {
  if (options.isReady && options.rawSql.trim() !== "") {
    return options.parseSql({
      sql: options.rawSql,
      ...(options.previousQuery !== undefined
        ? { previousQuery: options.previousQuery }
        : {}),
    });
  }
  return {
    query: StructuredQuery.makeEmpty(),
    isFullyMapped: true,
    unmappedReasons: [] as SqlFailedMappingReason[],
  };
}

function _queryToRawSql(nextQuery: StructuredQuery.Partial): string {
  if (nextQuery.dataSource === undefined) {
    return "";
  }
  try {
    return structuredQueryToSql(nextQuery);
  } catch {
    return "";
  }
}

function _withUpdatedColumns({
  query,
  columns,
}: {
  query: StructuredQuery.Partial;
  columns: readonly QueryColumn.T[];
}): StructuredQuery.Partial {
  const newColumnIds = columns.map(prop("id"));
  const newAggregations = makeObject(newColumnIds, {
    valueFn: (colId) => {
      return query.aggregations[colId] ?? "none";
    },
  });
  return {
    ...query,
    queryColumns: columns,
    aggregations: newAggregations,
  } as StructuredQuery.Partial;
}

function _withUpdatedColumnAggregation({
  query,
  payload,
}: {
  query: StructuredQuery.Partial;
  payload: {
    columnId: QueryColumn.Id;
    aggregation: QueryAggregationType.T;
  };
}): StructuredQuery.Partial {
  const { columnId, aggregation } = payload;
  const newQueryColumns = query.queryColumns.map((col) => {
    return col.id === columnId && col.aggregation !== aggregation
      ? { ...col, aggregation }
      : col;
  });
  return {
    ...query,
    queryColumns: newQueryColumns,
    aggregations: { ...query.aggregations, [columnId]: aggregation },
  } as StructuredQuery.Partial;
}

function _withUpdatedDataSource({
  query,
  dataSource,
  changeOptions,
}: {
  query: StructuredQuery.Partial;
  dataSource: QueryDataSource.T | undefined;
  changeOptions?: { limit?: number };
}): StructuredQuery.Partial {
  return {
    ...query,
    dataSource,
    ...(changeOptions?.limit !== undefined
      ? { limit: changeOptions.limit }
      : {}),
  } as StructuredQuery.Partial;
}

function _createManualQueryHandlers({
  query,
  applyQueryChange,
}: {
  query: StructuredQuery.Partial;
  applyQueryChange: (nextQuery: StructuredQuery.Partial) => void;
}): ManualQueryFormHandlers {
  return {
    onSetDataSource: (dataSource, changeOptions) => {
      applyQueryChange(
        _withUpdatedDataSource({ query, dataSource, changeOptions }),
      );
    },
    onSetColumns: (columns) => {
      applyQueryChange(_withUpdatedColumns({ query, columns }));
    },
    onSetColumnAggregation: (payload) => {
      applyQueryChange(_withUpdatedColumnAggregation({ query, payload }));
    },
    onSetOrderByColumn: (columnId) => {
      applyQueryChange({
        ...query,
        orderByColumn: columnId,
      } as StructuredQuery.Partial);
    },
    onSetOrderByDirection: (direction) => {
      applyQueryChange({
        ...query,
        orderByDirection: direction,
      } as StructuredQuery.Partial);
    },
    onSetFilters: ({ filters, sourceColumns }) => {
      applyQueryChange({
        ...query,
        filters,
        sourceColumns: sourceColumns ?? query.sourceColumns,
      });
    },
    onSetLimit: (limit) => {
      applyQueryChange({ ...query, limit } as StructuredQuery.Partial);
    },
  };
}

function useSyncedSqlMapping(rawSql: string): SyncedSqlMapping {
  const { parseSql, isReady } = useSqlToStructuredQuery();
  const [previousSqlMappingState, setPreviousSqlMappingState] = useState(() => {
    return {
      rawSql,
      isReady,
      parseSql,
      mapping: _parseSqlOrEmpty({ rawSql, isReady, parseSql }),
    };
  });
  let sqlMapping = previousSqlMappingState.mapping;
  if (
    previousSqlMappingState.rawSql !== rawSql ||
    previousSqlMappingState.isReady !== isReady ||
    previousSqlMappingState.parseSql !== parseSql
  ) {
    sqlMapping = _parseSqlOrEmpty({
      rawSql,
      isReady,
      parseSql,
      previousQuery: previousSqlMappingState.mapping.query,
    });
    setPreviousSqlMappingState({
      rawSql,
      isReady,
      parseSql,
      mapping: sqlMapping,
    });
  }
  return { sqlMapping, isReady, parseSql, setPreviousSqlMappingState };
}

/**
 * Backs the dashboard DataViz block's manual query form. Mirrors the slice of
 * `DataExplorerStateManager` that the form depends on, but keeps the
 * structured query derived from the block's `nlQuery.rawSql` and writes
 * regenerated SQL back through `onRawSqlChange`.
 */
export function useDashboardManualQueryState(
  options: Readonly<{
    rawSql: string;
    onRawSqlChange: (nextSql: string) => void;
  }>,
): DashboardManualQueryState {
  const { rawSql, onRawSqlChange } = options;
  const { sqlMapping, isReady, parseSql, setPreviousSqlMappingState } =
    useSyncedSqlMapping(rawSql);
  const applyQueryChange = useCallback(
    (nextQuery: StructuredQuery.Partial): void => {
      const nextSql = _queryToRawSql(nextQuery);
      setPreviousSqlMappingState({
        rawSql: nextSql,
        isReady,
        parseSql,
        mapping: { query: nextQuery, isFullyMapped: true, unmappedReasons: [] },
      });
      onRawSqlChange(nextSql);
    },
    [onRawSqlChange, isReady, parseSql, setPreviousSqlMappingState],
  );
  return {
    query: sqlMapping.query,
    isStructuredQueryInSync: sqlMapping.isFullyMapped,
    sqlSyncWarnings: sqlMapping.unmappedReasons,
    isParserReady: isReady,
    handlers: _createManualQueryHandlers({
      query: sqlMapping.query,
      applyQueryChange,
    }),
  };
}
