import {
  makeIdLookupMap,
  objectValues,
  prop,
  sortObjList,
  valNotEq,
} from "@avandar/utils";
import { quoteSqlIdentifier } from "@utils/sql/index.ts";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import { isEmptyQueryFilter } from "$/models/queries/StructuredQuery/QueryFilter.types.ts";
import { applyFilters } from "$/models/queries/StructuredQuery/structuredQueryToSql/applyFilters.ts";
import { applyHaving } from "$/models/queries/StructuredQuery/structuredQueryToSql/applyHaving/applyHaving.ts";
import { applyJoins } from "$/models/queries/StructuredQuery/structuredQueryToSql/applyJoins.ts";
import { makeFilterColumnFromStructuredQuery } from "$/models/queries/StructuredQuery/structuredQueryToSql/makeFilterColumnFromStructuredQuery.ts";
import { makeSqlExpressionFromQueryColumn } from "$/models/queries/StructuredQuery/structuredQueryToSql/makeSqlExpressionFromQueryColumn.ts";
import { sqlBuilder } from "$/models/queries/StructuredQuery/structuredQueryToSql/sqlBuilder.ts";
import { makeRelationRefFromQueryDataSource } from "$/models/relations/RelationRef/makeRelationRefFromQueryDataSource.ts";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type { StructuredQueryToSqlOptions } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql.types.ts";
import type { Knex } from "knex";

export type { StructuredQueryToSqlOptions } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql.types.ts";

/**
 * Gets the `QueryResult` column name a column emits, using the authoritative
 * aggregation map.
 */
function _getOrderByColumnName({
  column,
  aggregations,
}: {
  column: QueryColumn.T;
  aggregations: PartialStructuredQuery["aggregations"];
}): string {
  return QueryColumn.getDerivedColumnName({
    ...column,
    aggregation: aggregations[column.id],
  });
}

function _isPlainAggregation(
  aggregation:
    | PartialStructuredQuery["aggregations"][QueryColumn.Id]
    | undefined,
): boolean {
  return (
    aggregation === undefined ||
    aggregation === "none" ||
    aggregation === "group_by"
  );
}

function _getGroupByColumnNames({
  sortedQueryColumns,
  aggregations,
}: {
  sortedQueryColumns: readonly QueryColumn.T[];
  aggregations: PartialStructuredQuery["aggregations"];
}): string[] {
  const hasAnyAggregation = objectValues(aggregations).some(valNotEq("none"));
  if (!hasAnyAggregation) {
    return [];
  }
  return sortedQueryColumns
    .filter((column) => {
      return _isPlainAggregation(aggregations[column.id]);
    })
    .map((column) => {
      // The source column, not the result name: on a case type a renamed
      // field's name is also the record key's or another field's column.
      return QueryColumn.getSourceColumnName(column);
    });
}

function _buildSelectProjections(options: {
  sortedQueryColumns: readonly QueryColumn.T[];
  aggregations: PartialStructuredQuery["aggregations"];
  castTimestampsToISO: boolean;
}): Knex.Raw[] {
  const { sortedQueryColumns, aggregations, castTimestampsToISO } = options;
  return sortedQueryColumns.map((column) => {
    const aggregation = aggregations[column.id];
    const expression = makeSqlExpressionFromQueryColumn({
      column,
      aggregation,
    });
    const selection =
      castTimestampsToISO &&
      _isPlainAggregation(aggregation) &&
      AvaDataType.isDateOrTimestamp(column.baseColumn.dataType)
        ? `strftime(${expression}::TIMESTAMP, '%Y-%m-%dT%H:%M:%S.%fZ')`
        : expression;
    const queryResultColumnName = QueryColumn.getDerivedColumnName({
      ...column,
      aggregation,
    });
    return sqlBuilder.raw(
      `${selection} as ${quoteSqlIdentifier(queryResultColumnName)}`,
    );
  });
}

function _buildBaseSelectQuery({
  query,
  projections,
}: {
  query: PartialStructuredQuery;
  projections: readonly Knex.Raw[];
}): Knex.QueryBuilder | undefined {
  if (query.nestedSubquery) {
    const quotedAlias = quoteSqlIdentifier(
      query.nestedSubquery.alias ?? "subq",
    );
    return sqlBuilder
      .select(...projections)
      .fromRaw(`(${query.nestedSubquery.sql}) as ${quotedAlias}`);
  }
  if (query.dataSource === undefined) {
    return undefined;
  }
  // A dataset's table name is still its bare id, so stored SQL and bookmarked
  // `?sql=` URLs are unaffected; a concept resolves to its `concept_` prefixed
  // view. `RelationRef` owns both spellings, so this emitter never builds a
  // table name itself.
  const tableName = RelationRef.toTableName(
    makeRelationRefFromQueryDataSource(query.dataSource),
  );
  return tableName
    ? sqlBuilder.select(...projections).from(tableName)
    : undefined;
}

function _applyFilterClause(options: {
  sqlQuery: Knex.QueryBuilder;
  query: PartialStructuredQuery;
  clause: "where" | "having";
  columnTypes: StructuredQueryToSqlOptions["columnTypes"];
}): Knex.QueryBuilder {
  const { sqlQuery, query, clause, columnTypes } = options;
  const filter = clause === "where" ? query.filters : query.having;
  if (!filter || isEmptyQueryFilter(filter)) {
    return sqlQuery;
  }
  const apply = clause === "where" ? applyFilters : applyHaving;
  return apply(sqlQuery, filter, {
    columnTypes,
    getColumn: (columnId) => {
      return makeFilterColumnFromStructuredQuery({ columnId, clause, query });
    },
  });
}

type ApplyClausesOptions = {
  sqlQuery: Knex.QueryBuilder;
  query: PartialStructuredQuery;
  groupByColumnNames: readonly string[];
  orderByColumnName: string | undefined;
  columnTypes: StructuredQueryToSqlOptions["columnTypes"];
};

function _applyClauses(options: ApplyClausesOptions): Knex.QueryBuilder {
  const { query, groupByColumnNames, orderByColumnName, columnTypes } = options;
  let sqlQuery =
    query.joins.length > 0
      ? applyJoins(options.sqlQuery, query.joins)
      : options.sqlQuery;
  sqlQuery = _applyFilterClause({
    sqlQuery,
    query,
    clause: "where",
    columnTypes,
  });
  if (groupByColumnNames.length > 0) {
    sqlQuery = sqlQuery.groupByRaw(
      groupByColumnNames.map(quoteSqlIdentifier).join(", "),
    );
  }
  sqlQuery = _applyFilterClause({
    sqlQuery,
    query,
    clause: "having",
    columnTypes,
  });
  if (orderByColumnName && query.orderByDirection) {
    sqlQuery = sqlQuery.orderByRaw(
      `${quoteSqlIdentifier(orderByColumnName)} ${query.orderByDirection}`,
    );
  }
  if (query.limit) {
    sqlQuery = sqlQuery.limit(query.limit);
  }
  return query.offset ? sqlQuery.offset(query.offset) : sqlQuery;
}

/**
 * Builds the SQL for a structured query. Each projection is aliased to its
 * `QueryResult` column name, and filters reach their columns by column ID.
 * Empty when the query has neither a data source nor a nested subquery.
 *
 * Use it wherever a structured query has to run as SQL, for example to run a
 * query built in the query builder or to wrap a map layer's source query.
 */
export function structuredQueryToSql(
  query: PartialStructuredQuery,
  {
    castTimestampsToISO = false,
    columnTypes,
  }: StructuredQueryToSqlOptions = {},
): string {
  if (query.dataSource === undefined && query.nestedSubquery === undefined) {
    return "";
  }
  const sortedQueryColumns = sortObjList(query.queryColumns, {
    sortBy: prop("id"),
  });
  const projections = _buildSelectProjections({
    sortedQueryColumns,
    aggregations: query.aggregations,
    castTimestampsToISO,
  });
  const baseQuery = _buildBaseSelectQuery({ query, projections });
  if (!baseQuery) {
    return "";
  }
  const queryColumnLookup = makeIdLookupMap(sortedQueryColumns, { key: "id" });
  const orderByColumnName =
    query.orderByColumn && queryColumnLookup.has(query.orderByColumn)
      ? _getOrderByColumnName({
          column: queryColumnLookup.get(query.orderByColumn)!,
          aggregations: query.aggregations,
        })
      : undefined;
  const groupByColumnNames = _getGroupByColumnNames({
    sortedQueryColumns,
    aggregations: query.aggregations,
  });
  return _applyClauses({
    sqlQuery: baseQuery,
    query,
    groupByColumnNames,
    orderByColumnName,
    columnTypes,
  }).toString();
}
