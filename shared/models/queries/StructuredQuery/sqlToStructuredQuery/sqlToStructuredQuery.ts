import { Model } from "@avandar/models";
import { makeObject } from "@avandar/utils";
/**
 * Best-effort parser from a raw SQL string into a {@link
 * PartialStructuredQuery} that the manual query form can display.
 *
 * This is the unidirectional ingest path of the SQL/form sync: chat-generated
 * or hand-edited SQL is parsed into AST form using `node-sql-parser`, and
 * recognised shapes are mapped onto the manual query model. Anything we cannot
 * represent in the form (window functions, CTEs, UNIONs, subqueries, joins,
 * etc.) is reported through the `unmappedReasons` list so the UI can show an
 * "approximation only" badge.
 *
 * This orchestrator wires together the focused helpers in this directory:
 * `sqlAstReaders` (low-level AST value readers), `parseFromClause`
 * (FROM/JOIN), `parseFilterClauses` (WHERE/HAVING), and `parseSqlClauses`
 * (SELECT/ORDER BY/LIMIT/filter normalization).
 */
import { uuid } from "$/lib/uuid.ts";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import { QueryColumnReconciliation } from "$/models/queries/QueryColumn/QueryColumnReconciliation/QueryColumnReconciliation.ts";
import { EMPTY_QUERY_FILTER } from "$/models/queries/StructuredQuery/QueryFilter.types.ts";
import { mapSqlProjectionsToQueryColumns } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/mapSqlProjectionsToQueryColumns.ts";
import { parseFromClause } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/parseFromClause.ts";
import {
  collectUnsupportedSelectFlags,
  parseLimitAndOffset,
  parseNormalizedFilterClauses,
  parseOrderByClause,
  parseSingleSelectAst,
} from "$/models/queries/StructuredQuery/sqlToStructuredQuery/parseSqlClauses.ts";
import { reconcileMappedQueryColumns } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/reconcileMappedQueryColumns.ts";
import type { DatasetModel } from "$/models/datasets/Dataset/Dataset.types.ts";
import type { QueryAggregationType } from "$/models/queries/QueryAggregationType/QueryAggregationType.ts";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types.ts";
import type {
  DatasetWithColumns,
  SqlMappingInput,
  SqlMappingResult,
} from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlToStructuredQuery.types.ts";
import type {
  PartialStructuredQuery,
  StructuredQueryId,
} from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";

export type {
  SqlMappingInput,
  SqlMappingResult,
} from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlToStructuredQuery.types.ts";

/**
 * Make the empty result for the case where we could not produce anything
 * useful from the SQL.
 */
function _makeUnmappedResult(
  reasons: readonly SqlFailedMappingReason[],
): SqlMappingResult {
  const query: PartialStructuredQuery = Model.make("StructuredQuery", {
    id: uuid<StructuredQueryId>(),
    version: 1,
    dataSource: undefined,
    queryColumns: [],
    orderByColumn: undefined,
    orderByDirection: undefined,
    aggregations: {},
    filters: EMPTY_QUERY_FILTER,
    having: EMPTY_QUERY_FILTER,
    joins: [],
    offset: undefined,
    limit: undefined,
  } as const);
  return {
    query,
    isFullyMapped: false,
    unmappedReasons: reasons,
  };
}

function _reconcileSourceColumns({
  input,
  dataset,
}: {
  input: SqlMappingInput;
  dataset: DatasetWithColumns | undefined;
}): QueryColumn.T[] {
  if (!dataset) {
    return [];
  }
  const previousSourceKey = input.previousQuery?.dataSource
    ? Model.getTypedId(input.previousQuery.dataSource)
    : input.sourceColumns
      ? Model.getTypedId(dataset.dataset)
      : undefined;
  return QueryColumnReconciliation.reconcileSourceColumns({
    sourceKey: Model.getTypedId(dataset.dataset),
    previousSourceKey,
    previous: input.sourceColumns ?? input.previousQuery?.sourceColumns ?? [],
    incoming: dataset.columns.map(QueryColumn.makeFromDatasetColumn),
  });
}

type ReconcileColumnsForMappingOptions = {
  ast: Record<string, unknown>;
  input: SqlMappingInput;
  dataset: DatasetWithColumns | undefined;
  skipColumnHydration: boolean;
  unmappedReasons: SqlFailedMappingReason[];
};

type ReconciledMappingColumns = {
  queryColumns: QueryColumn.T[];
  aggregations: Record<QueryColumn.Id, QueryAggregationType.T>;
  sourceColumns: QueryColumn.T[];
};

function _reconcileColumnsForMapping(
  options: ReconcileColumnsForMappingOptions,
): ReconciledMappingColumns {
  const { ast, input, dataset, skipColumnHydration, unmappedReasons } = options;
  const projection = mapSqlProjectionsToQueryColumns({
    columnsList: ast.columns,
    groupBy: ast.groupby,
    dataset,
    skipColumnHydration,
  });
  unmappedReasons.push(...projection.unmappedReasons);
  const queryColumns = reconcileMappedQueryColumns({
    columns: projection.queryColumns.map((column) => {
      return { ...column, aggregation: projection.aggregations[column.id] };
    }),
    previousQuery: input.previousQuery,
    dataSource: dataset?.dataset,
  });
  const aggregations = makeObject(queryColumns, {
    key: "id",
    valueFn: (column) => {
      return column.aggregation ?? "none";
    },
  });
  return {
    queryColumns,
    aggregations,
    sourceColumns: _reconcileSourceColumns({ input, dataset }),
  };
}

function _buildStructuredQueryFromAst(options: {
  ast: Record<string, unknown>;
  input: SqlMappingInput;
  fromResolution: NonNullable<ReturnType<typeof parseFromClause>>;
  unmappedReasons: SqlFailedMappingReason[];
}): PartialStructuredQuery {
  const { ast, input, fromResolution, unmappedReasons } = options;
  const { base: dataset, nestedSubquery, joins } = fromResolution;
  const columns = _reconcileColumnsForMapping({
    ast,
    input,
    dataset,
    skipColumnHydration: !dataset || joins.length > 0 || !!nestedSubquery,
    unmappedReasons,
  });
  const ordering = parseOrderByClause({
    orderbyClause: ast.orderby,
    queryColumns: columns.queryColumns,
    unmappedReasons,
  });
  const pagination = parseLimitAndOffset(ast.limit);
  const filterClauses = parseNormalizedFilterClauses({
    whereNode: ast.where,
    havingNode: ast.having,
    sourceColumns: columns.sourceColumns,
    queryColumns: columns.queryColumns,
    unmappedReasons,
  });
  return Model.make("StructuredQuery", {
    id: uuid<StructuredQueryId>(),
    version: 1,
    dataSource: dataset?.dataset as DatasetModel["Read"],
    ...(nestedSubquery ? { nestedSubquery } : {}),
    ...columns,
    ...ordering,
    ...filterClauses,
    joins,
    ...pagination,
  } as const);
}

/**
 * Attempt to map an SQL string into a structured query for the manual form.
 * Always returns a result; check `isFullyMapped` to know whether anything
 * was dropped.
 */
export function sqlToStructuredQuery(input: SqlMappingInput): SqlMappingResult {
  const unmappedReasons: SqlFailedMappingReason[] = [];
  const parsed = parseSingleSelectAst(input.sql, unmappedReasons);
  if (!parsed.ast) {
    return _makeUnmappedResult(parsed.fatalReasons);
  }
  collectUnsupportedSelectFlags(parsed.ast, unmappedReasons);

  const fromResolution = parseFromClause(
    parsed.ast.from,
    input.datasets,
    unmappedReasons,
  );
  if (!fromResolution) {
    return _makeUnmappedResult(unmappedReasons);
  }

  const query = _buildStructuredQueryFromAst({
    ast: parsed.ast,
    input,
    fromResolution,
    unmappedReasons,
  });
  return {
    query,
    isFullyMapped: unmappedReasons.length === 0,
    unmappedReasons,
  };
}
