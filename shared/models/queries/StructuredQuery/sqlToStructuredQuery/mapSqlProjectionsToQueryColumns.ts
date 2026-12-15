import { Model } from "@avandar/models";
import { propEq } from "@avandar/utils";
import { uuid } from "$/lib/uuid.ts";
import {
  columnRefName,
  identifierToString,
  matchAggregation,
} from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlAstReaders.ts";
import type { DatasetColumnRead } from "$/models/datasets/DatasetColumn/DatasetColumn.types.ts";
import type { QueryAggregationTypeT } from "$/models/queries/QueryAggregationType/QueryAggregationType.types.ts";
import type {
  QueryColumnId,
  QueryColumnRead,
} from "$/models/queries/QueryColumn/QueryColumn.types.ts";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types.ts";
import type { SqlMappingInput } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlToStructuredQuery.types.ts";

/** Inputs for `mapSqlProjectionsToQueryColumns`. */
type MapSqlProjectionsToQueryColumnsOptions = {
  columnsList: unknown;
  groupBy: unknown;
  dataset: SqlMappingInput["datasets"][number] | undefined;
  skipColumnHydration: boolean;
};

type ProjectionAccumulator = {
  queryColumns: QueryColumnRead[];
  aggregations: Record<QueryColumnId, QueryAggregationTypeT>;
  unmappedReasons: SqlFailedMappingReason[];
};

function _matchColumn({
  columnName,
  columns,
}: {
  columnName: string;
  columns: readonly DatasetColumnRead[];
}): DatasetColumnRead | undefined {
  return columns.find((col) => {
    return col.name === columnName || col.originalName === columnName;
  });
}

function _makeQueryColumn({
  baseColumn,
  aggregation,
  outputAlias,
}: {
  baseColumn: DatasetColumnRead;
  aggregation: QueryAggregationTypeT | undefined;
  outputAlias?: string;
}): QueryColumnRead {
  return Model.make("QueryColumn", {
    id: uuid<QueryColumnId>(),
    baseColumn,
    aggregation,
    outputAlias,
  });
}

function _mapAggregateItem(options: {
  exprObj: Record<string, unknown>;
  outputAlias: string | undefined;
  columns: readonly DatasetColumnRead[];
  projectionAccumulator: ProjectionAccumulator;
}): void {
  const { exprObj, outputAlias, columns, projectionAccumulator } = options;
  const funcName = String(exprObj.name ?? "");
  const agg = matchAggregation(funcName);
  const args = exprObj.args as { expr?: unknown } | undefined;
  const colName = columnRefName(args?.expr);
  if (!agg) {
    projectionAccumulator.unmappedReasons.push({
      code: "selectUnsupportedAggregate",
      funcName,
    });
    return;
  }
  if (!colName) {
    projectionAccumulator.unmappedReasons.push({
      code: "aggregateComplexArgument",
      funcName,
    });
    return;
  }
  const matched = _matchColumn({ columnName: colName, columns });
  if (!matched) {
    projectionAccumulator.unmappedReasons.push({
      code: "aggregateUnknownColumn",
      columnName: colName,
    });
    return;
  }
  const queryColumn = _makeQueryColumn({
    baseColumn: matched,
    aggregation: agg,
    outputAlias,
  });
  projectionAccumulator.queryColumns.push(queryColumn);
  projectionAccumulator.aggregations[queryColumn.id] = agg;
}

function _mapColumnRefItem(options: {
  columnNode: unknown;
  outputAlias: string | undefined;
  columns: readonly DatasetColumnRead[];
  projectionAccumulator: ProjectionAccumulator;
}): void {
  const { columnNode, outputAlias, columns, projectionAccumulator } = options;
  const columnName = identifierToString(columnNode);
  if (!columnName) {
    projectionAccumulator.unmappedReasons.push({
      code: "selectUnnamedExpression",
    });
    return;
  }
  const matched = _matchColumn({ columnName, columns });
  if (!matched) {
    projectionAccumulator.unmappedReasons.push({
      code: "selectUnknownColumn",
      columnName,
    });
    return;
  }
  projectionAccumulator.queryColumns.push(
    _makeQueryColumn({
      baseColumn: matched,
      aggregation: undefined,
      outputAlias,
    }),
  );
}

function _isStarExpression(exprObj: Record<string, unknown>): boolean {
  return (
    exprObj.type === "star" ||
    (exprObj.type === "column_ref" && exprObj.column === "*")
  );
}

function _mapSelectItem({
  item,
  columns,
  projectionAccumulator,
}: {
  item: unknown;
  columns: readonly DatasetColumnRead[];
  projectionAccumulator: ProjectionAccumulator;
}): void {
  const expr = (item as { expr?: unknown }).expr;
  const outputAlias = identifierToString((item as { as?: unknown }).as);
  if (!expr || typeof expr !== "object") {
    projectionAccumulator.unmappedReasons.push({
      code: "selectItemUnrecognised",
    });
    return;
  }
  const exprObj = expr as Record<string, unknown>;
  const exprType = exprObj.type;

  // Star "*": expand all columns. node-sql-parser represents `*` as a
  // column_ref whose `column` is the literal string "*", or as a
  // separate `star` node depending on dialect.
  if (_isStarExpression(exprObj)) {
    columns.forEach((col) => {
      projectionAccumulator.queryColumns.push(
        _makeQueryColumn({ baseColumn: col, aggregation: undefined }),
      );
    });
    return;
  }

  if (exprType === "column_ref") {
    _mapColumnRefItem({
      columnNode: exprObj.column,
      outputAlias,
      columns,
      projectionAccumulator,
    });
    return;
  }

  if (exprType === "aggr_func") {
    _mapAggregateItem({ exprObj, outputAlias, columns, projectionAccumulator });
    return;
  }

  projectionAccumulator.unmappedReasons.push({
    code: "selectUnsupportedExpression",
    exprType: String(exprType),
  });
}

function _applyGroupByAggregations({
  groupBy,
  projectionAccumulator,
}: {
  groupBy: unknown;
  projectionAccumulator: ProjectionAccumulator;
}): void {
  const groupby = groupBy as { columns?: unknown } | null;
  const groupbyColumns = groupby?.columns;
  if (!Array.isArray(groupbyColumns)) {
    return;
  }
  groupbyColumns.forEach((node) => {
    const colName = columnRefName(node);
    if (!colName) {
      projectionAccumulator.unmappedReasons.push({ code: "groupByNonColumn" });
      return;
    }
    const match = projectionAccumulator.queryColumns.find(
      propEq("baseColumn.name", colName),
    );
    if (match && projectionAccumulator.aggregations[match.id] === "none") {
      projectionAccumulator.aggregations[match.id] = "group_by";
    }
  });
}

/**
 * Maps the SELECT list of parsed SQL onto query columns of its dataset, with
 * each column's aggregation and `outputAlias`, and marks the columns GROUP BY
 * names as `group_by`. Reports why each item it cannot map was dropped.
 *
 * Use it when turning parsed SQL into a structured query, for example so the
 * manual query form can show SQL that was written by hand.
 */
export function mapSqlProjectionsToQueryColumns({
  columnsList,
  groupBy,
  dataset,
  skipColumnHydration,
}: Readonly<MapSqlProjectionsToQueryColumnsOptions>): {
  queryColumns: QueryColumnRead[];
  aggregations: Record<QueryColumnId, QueryAggregationTypeT>;
  unmappedReasons: SqlFailedMappingReason[];
} {
  const projectionAccumulator: ProjectionAccumulator = {
    queryColumns: [],
    aggregations: {},
    unmappedReasons: [],
  };
  // Walk select columns. When the FROM is a nested subquery or has joins
  // we can't always tie columns back to a known dataset; in those cases we
  // skip column hydration and rely on the raw SQL still being the source
  // of truth.
  if (Array.isArray(columnsList) && !skipColumnHydration && dataset) {
    columnsList.forEach((item) => {
      _mapSelectItem({
        item,
        columns: dataset.columns,
        projectionAccumulator,
      });
    });
  }

  projectionAccumulator.queryColumns.forEach((col) => {
    if (projectionAccumulator.aggregations[col.id] === undefined) {
      projectionAccumulator.aggregations[col.id] = "none";
    }
  });

  _applyGroupByAggregations({ groupBy, projectionAccumulator });
  return projectionAccumulator;
}
