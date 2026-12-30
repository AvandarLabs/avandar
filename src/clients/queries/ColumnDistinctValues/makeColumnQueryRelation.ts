import { Model } from "@avandar/models";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { makeRelationRefFromQueryDataSource } from "$/models/relations/RelationRef/makeRelationRefFromQueryDataSource";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { NeededColumnsByDatasetId } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/**
 * Relation plan shared by `runColumnDistinctValuesQuery` and
 * `runColumnCardinalityQuery`.
 */
export type ColumnQueryRelationPlan =
  | {
      type: "table";
      tableName: string;
      columnNames: readonly string[];
      neededColumnsByDatasetId: NeededColumnsByDatasetId | undefined;
    }
  | {
      type: "subquery";
      sourceSql: string;
      columnNames: readonly string[];
      neededColumnsByDatasetId: NeededColumnsByDatasetId | undefined;
    };

function _collectFilterColumnIds(
  options: Readonly<{
    group: StructuredQuery.FilterGroup;
    ids: Set<QueryColumn.Id>;
  }>,
): void {
  const { group, ids } = options;
  group.rules.forEach((node) => {
    if (node.type === "group") {
      _collectFilterColumnIds({ group: node, ids });
    } else if (typeof node.columnId === "string") {
      ids.add(node.columnId);
    }
  });
}

function _getFilteredNeededColumns(
  options: Readonly<{
    dataSource: QueryDataSource.T;
    columns: readonly QueryColumn.T[];
    filters: StructuredQuery.FilterGroup;
    sourceColumns: readonly QueryColumn.T[];
  }>,
): NeededColumnsByDatasetId | undefined {
  const { dataSource, columns, filters, sourceColumns } = options;
  if (!Model.isOfModelType(dataSource, "Dataset")) {
    return undefined;
  }
  const filterColumnIds = new Set<QueryColumn.Id>();
  _collectFilterColumnIds({ group: filters, ids: filterColumnIds });
  const sourceColumnsById = new Map(
    sourceColumns.map((column) => {
      return [column.id, column] as const;
    }),
  );
  const neededNames = new Set<string>(
    columns.map(QueryColumn.getSourceColumnName),
  );
  filterColumnIds.forEach((columnId) => {
    const column = sourceColumnsById.get(columnId);
    if (column) {
      neededNames.add(QueryColumn.getSourceColumnName(column));
    }
  });
  return { [dataSource.id]: [...neededNames] };
}

function _makeTableRelationPlan(
  options: Readonly<{
    dataSource: QueryDataSource.T;
    columns: readonly QueryColumn.T[];
  }>,
): ColumnQueryRelationPlan {
  const { dataSource, columns } = options;
  const tableName = RelationRef.toTableName(
    makeRelationRefFromQueryDataSource(dataSource),
  );
  const columnNames = columns.map(QueryColumn.getSourceColumnName);
  const neededColumnsByDatasetId: NeededColumnsByDatasetId | undefined =
    Model.isOfModelType(dataSource, "Dataset")
      ? { [dataSource.id]: columnNames }
      : undefined;
  return { type: "table", tableName, columnNames, neededColumnsByDatasetId };
}

/**
 * Builds either a direct table read or a filtered `StructuredQuery` subquery
 * plan (with `neededColumnsByDatasetId` pruning on Dataset sources) for
 * `runColumnDistinctValuesQuery` and `runColumnCardinalityQuery`.
 */
export function makeColumnQueryRelation(
  options: Readonly<{
    dataSource: QueryDataSource.T;
    columns: readonly QueryColumn.T[];
    filters?: StructuredQuery.FilterGroup;
    sourceColumns?: readonly QueryColumn.T[];
  }>,
): ColumnQueryRelationPlan {
  const { dataSource, columns, filters, sourceColumns } = options;
  const hasActiveFilters =
    filters !== undefined &&
    filters.rules.length > 0 &&
    sourceColumns !== undefined;
  if (!hasActiveFilters) {
    return _makeTableRelationPlan({ dataSource, columns });
  }
  const query: StructuredQuery.T = {
    ...StructuredQuery.makeEmpty(),
    dataSource,
    queryColumns: [...columns],
    sourceColumns: [...sourceColumns],
    filters,
  };
  return {
    type: "subquery",
    sourceSql: structuredQueryToSql(query),
    columnNames: columns.map(QueryColumn.getDerivedColumnName),
    neededColumnsByDatasetId: _getFilteredNeededColumns({
      dataSource,
      columns,
      filters,
      sourceColumns,
    }),
  };
}
