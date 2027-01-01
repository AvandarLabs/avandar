/** Compares filters over derived relations with and without an SQL alias. */

import { assert, expect } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { convertAvaPageConfig } from "../convertAvaPageConfig";
import {
  makeChart,
  makeConfig,
  makeFilter,
} from "../fixtures/makeAvaPageConfigs";
import {
  A,
  B,
  FIELDS,
  FROM,
  discoverChartBindings,
  discoverResultColumns,
  itWithDuckDb as it,
  readFilteredChart,
  rows,
  seed,
} from "./sameNumbersFixtures";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { DuckDBConnection } from "@duckdb/node-api";

const COMPUTED = `SELECT upper(county) AS county, cases ${FROM}`;
const PASSED_THROUGH = `SELECT county, cases ${FROM}`;
const SHAPES = [
  {
    name: "computed wildcard",
    sql: `SELECT * FROM (${COMPUTED}) @inner`,
    columnName: "county",
  },
  {
    name: "unqualified computed column",
    sql: `SELECT county, cases FROM (${COMPUTED}) @inner`,
    columnName: "county",
  },
  {
    name: "pass-through wildcard",
    sql: `SELECT * FROM (${PASSED_THROUGH}) @inner`,
    columnName: "county",
    field: true,
  },
  {
    name: "twice nested",
    sql: `SELECT * FROM (SELECT * FROM (${COMPUTED}) @inner) @outer`,
    columnName: "county",
  },
  {
    name: "inside a CTE",
    sql: `WITH projected AS (SELECT * FROM (${COMPUTED}) @inner) SELECT * FROM projected`,
    columnName: "county",
  },
  {
    name: "joined wildcard",
    sql: `SELECT * FROM "${B}" base JOIN (SELECT upper(county) AS place, cases ${FROM}) @inner ON upper(base.county) = place`,
    columnName: "place",
  },
];

type ReadChartOptions = {
  connection: DuckDBConnection;
  sql: string;
  columnName: string;
  start: string | undefined;
  bound: boolean;
};

async function _makeFilteredConfig({
  connection,
  sql,
  columnName,
  start,
  bound,
}: Readonly<ReadChartOptions>) {
  const schema = bound
    ? await discoverChartBindings({ connection, sql })
    : undefined;
  return makeConfig({
    version: 5,
    content: [
      makeChart({
        rawSql: sql,
        version: bound ? 1 : 0,
        vizType: "table",
        vizConfig: { vizType: "table" },
        columnBindings: schema?.registry,
      }),
      makeFilter({ columnName, defaultValue: start }),
    ],
  });
}

async function _readChart({
  connection,
  sql,
  columnName,
  start,
  bound,
}: Readonly<ReadChartOptions>) {
  const config = await _makeFilteredConfig({
    connection,
    sql,
    columnName,
    start,
    bound,
  });
  const result = convertAvaPageConfig({ config, name: "Page", fields: FIELDS });
  assert(result.status === "converted");
  const { document, changes } = result;
  const [block] = DataPageDocument.getGadgetBlocks(document);
  assert(block);
  const settings = block.settings as ChartGadgetSettings;
  const resultColumns = (
    await discoverResultColumns({
      connection,
      sql: settings.query.sql,
    })
  ).map(({ name }) => {
    return name;
  });
  const filtered = readFilteredChart({
    block,
    filters: document.filters,
    fields: FIELDS,
    resultColumns,
  });
  return {
    savedSql: settings.query.sql,
    name: block.name,
    changes,
    targets: document.filters.flatMap(({ targets }) => {
      return targets;
    }),
    rows: await rows({ connection, sql: filtered.sql }),
  };
}

it.for(SHAPES)(
  "converts $name independently of the relation alias",
  async (shape, { connection }) => {
    await seed(connection);
    const unaliased = shape.sql.replaceAll(/ @(?:inner|outer)/g, "");
    const aliased = shape.sql
      .replace("@inner", "as inner_chart")
      .replace("@outer", "as outer_chart");
    const defaultValue = shape.field ? "Kern" : "KERN";
    for (const bound of [false, true]) {
      for (const start of [undefined, defaultValue]) {
        const options = {
          connection,
          columnName: shape.columnName,
          start,
          bound,
        };
        const oldSql = applyDataPageFiltersToSql({
          sql: unaliased,
          filters: [
            {
              filterId: "county",
              label: "County",
              columnName: shape.columnName,
              operator: "equals",
              value: start,
            },
          ],
        });
        const oldRows = await rows({ connection, sql: oldSql });
        const actual = await _readChart({ ...options, sql: unaliased });
        const control = await _readChart({ ...options, sql: aliased });
        // The original SQL inside a fixed predicate retains its author's alias.
        expect(actual).toEqual({
          ...control,
          savedSql: control.savedSql.replaceAll(
            / as (?:inner|outer)_chart/g,
            "",
          ),
          rows: oldRows,
        });
        if (shape.field) {
          expect(actual.targets).toEqual([
            { datasetId: A, columnName: "county" },
          ]);
        } else if (start) {
          expect(actual.name).toBe("Cases by month (County: KERN)");
          expect(
            actual.changes.map(({ kind }) => {
              return kind;
            }),
          ).toContain("filter_kept_in_query");
        } else {
          expect(
            actual.changes.map(({ kind }) => {
              return kind;
            }),
          ).toContain("filter_not_followed");
        }
      }
    }
  },
);

it("reports an uncertain column from a source the projection reader cannot describe", async ({
  connection,
}) => {
  await seed(connection);
  const sql = `SELECT * FROM "${A}" base, generate_series(1,2)`;
  const actual = await _readChart({
    connection,
    sql,
    columnName: "generate_series",
    start: "1",
    bound: false,
  });
  const oldSql = applyDataPageFiltersToSql({
    sql,
    filters: [
      {
        filterId: "county",
        label: "County",
        columnName: "generate_series",
        operator: "equals",
        value: "1",
      },
    ],
  });
  expect(await rows({ connection, sql: oldSql })).toHaveLength(7);
  expect(actual.rows).toHaveLength(14);
  expect(actual.changes).toContainEqual(
    expect.objectContaining({ blockId: "chart", kind: "numbers_may_change" }),
  );
});
