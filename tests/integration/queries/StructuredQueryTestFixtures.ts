import { Model } from "@avandar/models";
import { propEq } from "@avandar/utils";
import { expect, it } from "vitest";
import { ConceptStatusColumn } from "$/models/queries/ConceptStatusColumn/ConceptStatusColumn";
import { EMPTY_QUERY_FILTER } from "$/models/queries/StructuredQuery/QueryFilter.types";
import { sqlToStructuredQuery } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlToStructuredQuery";
import { makeFilterColumnFromStructuredQuery } from "$/models/queries/StructuredQuery/structuredQueryToSql/makeFilterColumnFromStructuredQuery";
import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import { withDuckDb } from "./executedDuckDb";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetModel } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptModel } from "$/models/ontology/Concept/Concept.types";
import type { QueryAggregationTypeT } from "$/models/queries/QueryAggregationType/QueryAggregationType.types";
import type {
  QueryColumnId,
  QueryColumnRead,
} from "$/models/queries/QueryColumn/QueryColumn.types";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource.types";
import type { QueryFilterGroup } from "$/models/queries/StructuredQuery/QueryFilter.types";
import type { QueryJoin } from "$/models/queries/StructuredQuery/QueryJoin.types";
import type {
  OrderByDirection,
  PartialStructuredQuery,
  StructuredQueryId,
} from "$/models/queries/StructuredQuery/StructuredQuery.types";
import type { DuckDBConnection } from "@duckdb/node-api";

type MakeColumnOptions = {
  id: string;
  name: string;
  dataType?: AvaDataType.T;
  aggregation?: QueryAggregationTypeT;
};

type MakeConceptAttributeColumnOptions = {
  id: string;
  name: string;
  dataType?: AvaDataType.T;
  aggregation?: QueryAggregationTypeT;
  /** The view column the field reads when it is not the field's own name. */
  sourceColumnName?: string;
  /** The result name the field takes when it is not the field's own name. */
  resultColumnName?: string;
  /** Whether the field keeps every value, which the view emits as a list. */
  isArray?: boolean;
};

type MakeQueryOptions = {
  dataSource: QueryDataSource;
  columns: readonly QueryColumnRead[];
  sourceColumns?: readonly QueryColumnRead[];
  filters?: QueryFilterGroup;
  having?: QueryFilterGroup;
  joins?: readonly QueryJoin[];
  orderByColumn?: QueryColumnId;
  orderByDirection?: OrderByDirection;
  limit?: number;
  offset?: number;
};

/**
 * The concept the concept cases query. `_FIXTURE_SQL` builds its table by
 * hand rather than through `buildConceptViewSql`, because those cases check
 * the emitter: that a `Concept` source resolves to the table name
 * `RelationRef.toTableName` derives, and that group-by and aggregation reach
 * a `ConceptAttribute`.
 */
const _CONCEPT_ID = "cccccccc-3333-4333-8333-cccccccccccc";

const _CONCEPT_TABLE_NAME = RelationRef.toTableName({
  kind: "concept",
  id: _CONCEPT_ID as Concept.Id,
});

/**
 * The DDL for the tables every case queries. `_runQuery` runs it before each
 * query, and a case that opens its own connection runs it directly.
 */
const _FIXTURE_SQL = `
  CREATE TABLE cases AS SELECT * FROM (VALUES
    ('North', 'confirmed', 5),
    ('North', 'suspected', 2),
    ('South', 'confirmed', 3),
    ('East', 'confirmed', 1)
  ) AS t(district, status, cnt);

  CREATE TABLE districts AS SELECT * FROM (VALUES
    ('north', 'North'),
    ('south', 'South'),
    ('west', 'West')
  ) AS t(district_key, district_label);

  CREATE TABLE populations AS SELECT * FROM (VALUES
    ('north', 100),
    ('south', 50)
  ) AS t(pop_key, population);

  CREATE TABLE "${_CONCEPT_TABLE_NAME}" AS SELECT * FROM (VALUES
    ('p1', 'North', 5, 'Confirmed', 'k1', 10, 20, ['mild', 'rash']),
    ('p2', 'North', 2, 'Suspected', 'k2', 11, 21, ['mild', 'rash']),
    ('p3', 'South', 3, 'Confirmed', 'k3', 12, 22, ['severe']),
    ('p4', 'East', 1, 'Ruled out', 'k4', 13, 23, [])
  ) AS t(external_id, region, headcount, status, external_id_2, age, "Age_2", symptoms);
`;

/** A dataset whose `id` is used verbatim as the FROM table name. */
function _makeDataset(tableName: string): DatasetModel["Read"] {
  return Model.make("Dataset", {
    id: tableName,
    name: tableName,
  }) as unknown as DatasetModel["Read"];
}

/**
 * A query column wrapping a dataset column. `id` is passed explicitly
 * because `structuredQueryToSql` sorts the SELECT list by column id.
 */
function _makeColumn(args: MakeColumnOptions): QueryColumnRead {
  return Model.make("QueryColumn", {
    id: args.id as QueryColumnId,
    baseColumn: Model.make("DatasetColumn", {
      id: `dc_${args.name}`,
      name: args.name,
      originalName: args.name,
      dataType: args.dataType ?? "varchar",
      columnIdx: 0,
    }),
    aggregation: args.aggregation,
  }) as unknown as QueryColumnRead;
}

/** The concept the concept cases query, as a `QueryDataSource` model row. */
function _makeConcept(): ConceptModel["Read"] {
  return Model.make("Concept", {
    id: _CONCEPT_ID,
    name: "Household",
  }) as unknown as ConceptModel["Read"];
}

/**
 * A query column wrapping a concept attribute. Everything the emitter reads
 * off a base column, the `name` and the `dataType`, a `ConceptAttribute`
 * carries too, which is why the aggregation pass needs no second arm for it.
 */
function _makeConceptAttributeColumn(
  args: MakeConceptAttributeColumnOptions,
): QueryColumnRead {
  return Model.make("QueryColumn", {
    id: args.id as QueryColumnId,
    baseColumn: Model.make("ConceptAttribute", {
      id: `ca_${args.name}`,
      name: args.name,
      dataType: args.dataType ?? "varchar",
      isLabel: false,
      isIdentifier: false,
      isArray: args.isArray ?? false,
    }),
    aggregation: args.aggregation,
    ...(args.sourceColumnName === undefined
      ? {}
      : { sourceColumnName: args.sourceColumnName }),
    ...(args.resultColumnName === undefined
      ? {}
      : { resultColumnName: args.resultColumnName }),
  }) as unknown as QueryColumnRead;
}

/**
 * A query column over the fixture concept's built-in `status` column, built
 * with the same `ConceptStatusColumn.fromConceptId` the Data Explorer uses, so
 * its name is the one the concept view emits.
 */
function _makeConceptStatusColumn(options: {
  id: string;
  aggregation?: QueryAggregationTypeT;
}): QueryColumnRead {
  return Model.make("QueryColumn", {
    id: options.id as QueryColumnId,
    baseColumn: ConceptStatusColumn.fromConceptId(_CONCEPT_ID as Concept.Id),
    aggregation: options.aggregation,
  });
}

/**
 * Builds a structured query over `dataSource` with the given columns. The
 * `aggregations` map is derived from each column's own `aggregation` so the
 * two stay consistent, which is what the app does.
 */
function _makeQuery(args: MakeQueryOptions): PartialStructuredQuery {
  const aggregations = Object.fromEntries(
    args.columns.map((column) => {
      return [column.id, column.aggregation ?? "none"];
    }),
  );

  return Model.make("StructuredQuery", {
    id: "q1" as StructuredQueryId,
    version: 1 as const,
    dataSource: args.dataSource,
    queryColumns: args.columns,
    sourceColumns: args.sourceColumns ?? args.columns,
    orderByColumn: args.orderByColumn,
    orderByDirection: args.orderByDirection,
    aggregations,
    filters: args.filters ?? EMPTY_QUERY_FILTER,
    having: args.having ?? EMPTY_QUERY_FILTER,
    joins: args.joins ?? [],
    offset: args.offset,
    limit: args.limit,
  }) as unknown as PartialStructuredQuery;
}

function _normalizeValue(value: unknown): unknown {
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "toDouble" in value &&
    typeof value.toDouble === "function"
  ) {
    return (value as { toDouble: () => number }).toDouble();
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "items" in value &&
    Array.isArray(value.items)
  ) {
    return value.items.map(_normalizeValue);
  }
  return value;
}

/**
 * DuckDB returns integer aggregates as `bigint`, decimals as objects and
 * lists as wrapper objects. Normalising to `number` and plain arrays keeps
 * the row assertions readable while still comparing real values.
 */
function _normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      return [key, _normalizeValue(value)];
    }),
  );
}

/** Creates the fixture tables, runs `sql`, and returns the rows. */
async function _runQuery(sql: string): Promise<Array<Record<string, unknown>>> {
  return withDuckDb(async (connection: DuckDBConnection) => {
    await connection.run(_FIXTURE_SQL);
    const result = await connection.runAndReadAll(sql);
    return result.getRowObjects().map(_normalizeRow);
  });
}

function _getParserDatasets(): Array<{
  dataset: Dataset.T;
  columns: DatasetColumn.T[];
}> {
  return [
    {
      dataset: _makeDataset("cases"),
      columns: [
        _makeColumn({ id: "district", name: "district" }),
        _makeColumn({ id: "cnt", name: "cnt", dataType: "bigint" }),
        _makeColumn({ id: "status", name: "status" }),
      ].map((column) => {
        return column.baseColumn as DatasetColumn.T;
      }),
    },
  ];
}
/**
 * Builders and a DuckDB runner for the executed `structuredQueryToSql` tests
 * of plain queries, concept sources, and the SQL and form round trip. Each
 * case builds a structured query, runs the emitted SQL against real tables
 * in an in-memory DuckDB, and asserts the rows, since a snapshot of SQL text
 * stays green when the SQL is subtly wrong.
 */
export const StructuredQueryTestFixtures = {
  /** Prop eq used by the queries test assertions. */
  propEq,
  /** SQL to structured query used by the queries test assertions. */
  sqlToStructuredQuery,
  /** Makes filter column from structured query. */
  makeFilterColumnFromStructuredQuery,
  /** Structured query to SQL used by the queries test assertions. */
  structuredQueryToSql,
  /** With duck db used by the queries test assertions. */
  withDuckDb,
  /** Expect used by the queries test assertions. */
  expect,
  /** It used by the queries test assertions. */
  it,
  /** Fixture SQL used by the queries test assertions. */
  _FIXTURE_SQL,
  /** Makes dataset. */
  _makeDataset,
  /** Makes column. */
  _makeColumn,
  /** Makes concept. */
  _makeConcept,
  /** Makes concept attribute column. */
  _makeConceptAttributeColumn,
  /** Makes concept status column. */
  _makeConceptStatusColumn,
  /** Makes query. */
  _makeQuery,
  /** Normalizes row. */
  _normalizeRow,
  /** Runs query. */
  _runQuery,
  /** Returns parser datasets. */
  _getParserDatasets,
};
