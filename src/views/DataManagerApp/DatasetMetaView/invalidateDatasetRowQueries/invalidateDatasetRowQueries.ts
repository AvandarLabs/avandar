import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { ConceptRecordValuesClient } from "@/clients/ontology/ConceptRecordValuesClient/ConceptRecordValuesClient";
import {
  COLUMN_CARDINALITIES_QUERY_KEY,
  COLUMN_DISTINCT_VALUES_QUERY_KEY,
} from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { isDataQueryKey } from "@/views/DataExplorerApp/useDataQuery/isDataQueryKey";
import type {
  QueryClient,
  QueryFilters,
  QueryKey,
} from "@tanstack/react-query";

/**
 * Whether a refresh may cancel and re-run a data query. False when its SQL
 * writes, because running it again would repeat the write.
 */
function _isRestartableDataQueryKey(queryKey: QueryKey): boolean {
  if (!isDataQueryKey(queryKey)) {
    return false;
  }
  const rawSql = queryKey[3];
  // A structured query has no raw SQL: the form only generates reads.
  if (typeof rawSql !== "string") {
    return true;
  }
  try {
    return (
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(rawSql).kind !== "mutating"
    );
  } catch {
    // SQL the analyzer cannot read is refused before it runs, so it never
    // wrote anything a re-run could repeat.
    return true;
  }
}

/**
 * Re-runs one family of row queries. The cancel comes first because
 * invalidating alone lets a request already in flight finish, and then keeps
 * the rows it read before the refresh as fresh data.
 */
async function _restartRowQueries(
  options: Readonly<{ queryClient: QueryClient; filters: QueryFilters }>,
): Promise<void> {
  const { queryClient, filters } = options;
  await queryClient.cancelQueries(filters);
  await queryClient.invalidateQueries(filters);
}

/**
 * Cancels and marks stale every query that shows a dataset's rows, so the ones
 * on screen re-run against the rows a refresh just acquired: the dataset
 * page's preview, metadata and column summaries, every data query, every
 * column distinct-values and cardinality query, and every case type record's
 * field values. A data query's key names its SQL, and a record value's key
 * names its case type, not the datasets either reads, so all of them are
 * marked, except a data query whose SQL writes.
 */
export async function invalidateDatasetRowQueries(
  queryClient: QueryClient,
): Promise<void> {
  const rowQueryFilters: readonly QueryFilters[] = [
    { queryKey: [DatasetQueryClient.getClientName()] },
    {
      predicate: (query) => {
        return _isRestartableDataQueryKey(query.queryKey);
      },
    },
    { queryKey: [COLUMN_DISTINCT_VALUES_QUERY_KEY] },
    { queryKey: [COLUMN_CARDINALITIES_QUERY_KEY] },
    { queryKey: [ConceptRecordValuesClient.getClientName()] },
  ];
  await Promise.all(
    rowQueryFilters.map((filters) => {
      return _restartRowQueries({ queryClient, filters });
    }),
  );
}
