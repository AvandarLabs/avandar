import { DuckDBTypeId } from "@duckdb/node-api";
import { expect, it } from "vitest";
import { applyFiltersToSql } from "$/models/DataPage/filters/applyFiltersToSql/applyFiltersToSql";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import { convertGadgetBlock } from "../convertGadgetBlock/convertGadgetBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { DuckDBConnection } from "@duckdb/node-api";

/** Runs each SQL comparison with a fresh in-memory DuckDB connection. */
export const itWithDuckDb = it.extend<{ connection: DuckDBConnection }>({
  /** Connection closed automatically when the test completes. */
  connection: async ({ task: _task }, use) => {
    await withDuckDb(use);
  },
});

/** Primary dataset used by the legacy and converted queries. */
export const A = "11111111-1111-4111-8111-111111111111";

/** Second dataset used to test more than one source field. */
export const B = "22222222-2222-4222-8222-222222222222";

/** Source clause for the primary fixture dataset. */
export const FROM = `FROM "${A}"`;

/** Source field types and names exposed to chart conversion. */
export const FIELDS = {
  /** Columns available from each fixture dataset. */
  datasets: { [A]: ["county", "cases", "id"], [B]: ["county", "beds"] },
  /** The fixtures have no case-type sources. */
  caseTypes: {},
};

/** Seeds the default table for result comparisons. */
export async function seed(connection: DuckDBConnection): Promise<void> {
  await connection.run(`CREATE TABLE "${A}" AS SELECT * FROM (VALUES
    ('Alpine', 6, 1), ('Kern', 5, 2), ('Alpine', 1, 3),
    ('Kern', 5, 4), ('Mono', 3, 5), ('Kern', 2, 6), (NULL, 4, 7)
  ) t(county, cases, id)`);
  await connection.run(`CREATE TABLE "${B}" AS SELECT * FROM (VALUES
    ('Kern', 8), ('Alpine', 3), ('Mono', 7)
  ) t(county, beds)`);
}

/** Reads a query result in a shape suitable for comparison. */
export async function rows({
  connection,
  sql,
}: Readonly<{ connection: DuckDBConnection; sql: string }>): Promise<string[]> {
  const reader = await connection.runAndReadAll(sql);
  return reader
    .getRowsJson()
    .map((row) => {
      return JSON.stringify(row);
    })
    .sort();
}

function _makeLegacyFilterSql({
  lastStatement,
  columnName,
}: Readonly<{
  lastStatement: string;
  columnName: string;
}>): string {
  return applyDataPageFiltersToSql({
    sql: lastStatement,
    filters: [
      {
        filterId: "county",
        label: "County",
        columnName,
        operator: "equals",
        value: "Kern",
      },
    ],
  });
}

/** Runs the saved and converted predicates against the same rows. */
export async function compare({
  connection,
  sql,
  columnName,
}: Readonly<{
  connection: DuckDBConnection;
  sql: string;
  columnName: string;
}>): Promise<{ oldRows: string[]; newRows: string[] }> {
  const { earlierStatements, lastStatement } =
    GadgetSql.splitLastStatement(sql);
  const oldFiltered = _makeLegacyFilterSql({ lastStatement, columnName });
  const converted = applyFiltersToSql({
    sql,
    filters: [
      {
        filterId: "county",
        label: "County",
        target: { datasetId: A, columnName: "county" },
        test: { in: ["Kern"] },
      },
    ],
    fields: FIELDS,
    resultColumns: [columnName],
  });
  expect(converted.status).toBe("applied");
  if (converted.status !== "applied") {
    throw new Error("Expected a filtered query");
  }
  return {
    oldRows: await rows({
      connection,
      sql: `${earlierStatements}${oldFiltered}`,
    }),
    newRows: await rows({ connection, sql: converted.sql }),
  };
}

/** Reads the bound column registry for a chart query. */
export async function discoverChartBindings({
  connection,
  sql,
  previous,
}: Readonly<{
  connection: DuckDBConnection;
  sql: string;
  previous?: QueryResultColumnBindings.Registry;
}>): Promise<QueryResultColumnBindings.T> {
  const columns = await discoverResultColumns({ connection, sql });
  return reconcileQueryResultColumnBindings({
    columns,
    previous,
    scopeKey: "chart",
    sqlKey: sql,
    projections: makeProjectionDescriptorsFromSql({ sql, columns }),
  });
}

/** Discovers the actual result columns in DuckDB. */
export async function discoverResultColumns({
  connection,
  sql,
}: Readonly<{ connection: DuckDBConnection; sql: string }>): Promise<
  QueryResult.Column[]
> {
  const reader = await connection.runAndReadAll(sql);
  return reader.columnNames().map((name, index) => {
    const type = reader.columnTypeId(index);
    return {
      name,
      dataType:
        type === DuckDBTypeId.BIGINT || type === DuckDBTypeId.INTEGER
          ? "bigint"
          : "varchar",
      ...(type === DuckDBTypeId.LIST ? { isArray: true } : {}),
    };
  });
}

/** Builds a saved chart around the fixture query. */
export function legacyChart({
  sql,
  id,
}: Readonly<{ sql: string; id: string }>): {
  props: Extract<DataVizPBlockProps, { columnBindingVersion: 0 }> & {
    id: string;
    vizConfig: { vizType: "table" };
  };
  block: DataPageDocument.GadgetBlock;
} {
  const props = {
    id,
    nlQuery: { rawSql: sql, prompt: "Cases by county", generations: [] },
    vizType: "table",
    vizConfig: { vizType: "table" },
    columnBindingVersion: 0,
    localFilters: [],
    globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
  } satisfies DataVizPBlockProps & { id: string };
  return { props, block: convertChartBlock(props) };
}

/** Finds the converted chart for a saved chart fixture. */
export function convertChartBlock(
  props: DataVizPBlockProps & { id: string },
): DataPageDocument.GadgetBlock {
  const { block } = convertGadgetBlock({
    block: { type: "DataViz", props },
    getId: () => {
      return props.id;
    },
  });
  if (!block) {
    throw new Error("Expected a converted chart");
  }
  return block;
}

/** Reads the filtered SQL and targets from the chart. */
export function readFilteredChart(
  options: Readonly<{
    block: DataPageDocument.GadgetBlock;
    filters: readonly DataPageDocument.Filter[];
    fields: SourceFields;
    resultColumns?: readonly string[];
  }>,
): { sql: string; targets: DataPageDocument.FieldTarget[] } {
  const { block, filters, fields, resultColumns } = options;
  const settings = block.settings as ChartGadgetSettings;
  const choices = FilterChoices.fromDefaults([
    ...filters,
    ...(block.ownFilters ?? []),
  ]);
  const { applied } = BlockFilterScope.get({ block, filters, choices, fields });
  const result = applyFiltersToSql({
    sql: settings.query.sql,
    filters: applied,
    fields,
    resultColumns,
  });
  if (result.status !== "applied") {
    throw new Error("Expected an executable converted query");
  }
  return {
    sql: result.sql,
    targets: applied.map(({ target }) => {
      return target;
    }),
  };
}
