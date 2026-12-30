import { applyDataPageFiltersToSql } from "./applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { makeLocalFilterColumnBindingsFromLocalFilters } from "./makeLocalFilterColumnBindingsFromLocalFilters/makeLocalFilterColumnBindingsFromLocalFilters";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { DataPageFilterRecord } from "./DataPageFilterStateManager";
import type { LocalFilter } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { LocalFilterStateApi } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/useLocalFilterState";

type UseApplyDataPageFiltersToSqlOptions = {
  rawSql: string;
  columns: readonly QueryResult.ColumnWithId[] | undefined;
  globalFilters: readonly DataPageFilterRecord[];
  localFilters: readonly LocalFilter[];
  localFilterState: LocalFilterStateApi;
};

/**
 * Returns a chart's SQL wrapped with its bound data page filters and its local
 * filters, each local filter applied by the current `QueryResult` column name
 * of its column ID. Undefined until the chart's columns are known, so no
 * filtered query runs before the filters can bind. Use it to get the SQL a
 * chart runs, for example to fetch a data page chart's rows.
 */
export function useApplyDataPageFiltersToSql(
  options: Readonly<UseApplyDataPageFiltersToSqlOptions>,
): string | undefined {
  if (!options.columns) {
    return undefined;
  }
  const globalSql = applyDataPageFiltersToSql({
    sql: options.rawSql,
    filters: options.globalFilters,
  });
  const local = makeLocalFilterColumnBindingsFromLocalFilters({
    filters: options.localFilters,
    columns: options.columns,
    valuesById: options.localFilterState.valuesById,
  });
  return local.resolvedFilters.length
    ? applyDataPageFiltersToSql({
        sql: globalSql,
        filters: local.resolvedFilters,
      })
    : globalSql;
}
