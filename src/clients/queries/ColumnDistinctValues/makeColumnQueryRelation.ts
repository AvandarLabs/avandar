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
      neededColumnsByDatasetId: undefined;
    };

/**
 * Builds either a direct table read (with `neededColumnsByDatasetId` pruning
 * for unfiltered datasets) or a filtered `StructuredQuery` subquery plan for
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

  if (hasActiveFilters) {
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
      neededColumnsByDatasetId: undefined,
    };
  }

  const tableName = RelationRef.toTableName(
    makeRelationRefFromQueryDataSource(dataSource),
  );
  const columnNames = columns.map(QueryColumn.getSourceColumnName);
  const neededColumnsByDatasetId: NeededColumnsByDatasetId | undefined =
    Model.isOfModelType(dataSource, "Dataset")
      ? { [dataSource.id]: columnNames }
      : undefined;

  return {
    type: "table",
    tableName,
    columnNames,
    neededColumnsByDatasetId,
  };
}
