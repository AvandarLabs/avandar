/** Checks that converted chart settings bind to the columns DuckDB returns. */

import { expect } from "vitest";
import { makeChart, makeFilter } from "../fixtures/makeAvaPageConfigs";
import {
  A,
  FIELDS,
  FROM,
  itWithDuckDb as it,
  rows,
  seed,
} from "./sameNumbersFixtures";
import {
  convertSavedChart,
  getReboundChartUi,
  saveBar,
} from "./savedChartBindingsFixtures";

it.for([
  {
    projection: "county AS old_alias, cases, id",
    current: "county AS new_alias, cases",
    axis: "old_alias",
    currentAxis: "new_alias",
    series: "cases",
    group: "",
  },
  {
    projection: "county, sum(cases) AS total",
    current: "county, sum(cases) AS total",
    axis: "county",
    currentAxis: "county",
    series: "total",
    group: " GROUP BY county",
  },
  {
    projection: "county, sum(cases)",
    current: "county, sum(cases)",
    axis: "county",
    currentAxis: "county",
    series: "sum(cases)",
    group: " GROUP BY county",
  },
  {
    projection: "county AS place, cases AS total",
    current: "county AS total, cases AS place",
    axis: "place",
    currentAxis: "total",
    series: "total",
    currentSeries: "place",
    group: "",
  },
  {
    projection: "county, sum(cases) AS total, min(id) AS lowest",
    current: "county, sum(cases) AS total",
    axis: "county",
    currentAxis: "county",
    series: "total",
    group: " GROUP BY county",
    fixed: "7",
  },
])(
  "retains drawing bindings after editing $projection",
  async (test, { connection }) => {
    await seed(connection);
    const oldSql = `SELECT ${test.projection} ${FROM} WHERE id > 190120${test.group}`;
    const sql = `SELECT ${test.current} ${FROM} WHERE id > 2${test.group}`;
    const saved = await saveBar({
      connection,
      sql: oldSql,
      axis: test.axis,
      series: test.series,
    });
    const content = [
      makeChart({
        rawSql: sql,
        vizConfig: saved.vizConfig,
        columnBindings: {
          ...saved.registry,
          historical: "private_registry_field",
          columns: saved.registry.columns.map((column) => {
            return {
              ...column,
              bucketGrain: "month",
              expressionKey: "private_expression",
              historical: "private_column_field",
            };
          }),
        },
      }),
      ...(test.fixed
        ? [
            makeFilter({
              columnName: "total",
              label: "Total",
              defaultValue: test.fixed,
            }),
          ]
        : []),
    ];
    const { block, settings, registry, changes, document } = convertSavedChart({
      content,
    });
    expect(registry.sqlKey).toBe(settings.query.sql);
    const [axis, series] = saved.registry.columns;
    expect(registry.columns).toEqual([
      {
        id: axis?.id,
        name: test.currentAxis,
        dataType: axis?.dataType,
        expressionKey: axis?.sqlExpressionKey,
        sqlExpressionKey: axis?.sqlExpressionKey,
      },
      {
        id: series?.id,
        name: test.currentSeries ?? test.series,
        dataType: series?.dataType,
        expressionKey: series?.sqlExpressionKey,
        sqlExpressionKey: series?.sqlExpressionKey,
      },
    ]);
    expect(
      changes.map(({ kind }) => {
        return kind;
      }),
    ).not.toContain("chart_bindings_cleared");
    const stored = JSON.stringify({ block, changes });
    expect(stored).not.toMatch(/old_alias|190120|private_/);
    expect(convertSavedChart({ content }).document).toEqual(document);
    const ui = await getReboundChartUi({ connection, settings });
    expect(ui.issues).toEqual([]);
    expect(ui.config).toMatchObject({
      xAxisKey: test.currentAxis,
      series: [{ key: test.currentSeries ?? test.series }],
    });
    if (test.fixed) {
      expect(await rows({ connection, sql: settings.query.sql })).toEqual([
        '["Kern","7"]',
      ]);
      expect(
        changes.map(({ kind }) => {
          return kind;
        }),
      ).toContain("filter_kept_in_query");
    }
  },
);

it.for([
  {
    sql: `SELECT id AS place, cases ${FROM}`,
    kept: ["cases"],
    missing: ["xAxisKey"],
  },
  {
    sql: `SELECT upper(county) AS place, cases ${FROM}`,
    kept: [],
    missing: ["xAxisKey", "series.0.key"],
  },
])(
  "reports only drawing columns lost by $sql",
  async ({ sql, kept, missing }, { connection }) => {
    await seed(connection);
    const saved = await saveBar({
      connection,
      sql: `SELECT county AS place, cases ${FROM}`,
      axis: "place",
      series: "cases",
    });
    const { settings, registry, changes } = convertSavedChart({
      content: [
        makeChart({
          rawSql: sql,
          vizConfig: saved.vizConfig,
          columnBindings: saved.registry,
        }),
      ],
    });
    expect(
      registry.columns.map(({ name }) => {
        return name;
      }),
    ).toEqual(kept);
    expect(changes).toEqual([
      {
        blockId: "chart",
        kind: "chart_bindings_cleared",
        detail: expect.any(String),
      },
    ]);
    expect(changes[0]?.detail).not.toContain("place");
    expect(
      (await getReboundChartUi({ connection, settings })).issues.map(
        ({ target }) => {
          return target;
        },
      ),
    ).toEqual(missing);
  },
);

it("keeps only exported wildcard fields and preserves their saved list marker", async ({
  connection,
}) => {
  await seed(connection);
  await connection.run(
    `ALTER TABLE "${A}" ADD COLUMN tags VARCHAR[] DEFAULT ['test']`,
  );
  const saved = await saveBar({
    connection,
    sql: `SELECT county, cases, tags, id ${FROM}`,
    axis: "county",
    series: "cases",
  });
  const { registry, changes } = convertSavedChart({
    content: [
      makeChart({
        rawSql: `SELECT * ${FROM}`,
        vizConfig: saved.vizConfig,
        columnBindings: saved.registry,
      }),
    ],
    fields: { ...FIELDS, datasets: { [A]: ["county", "cases", "tags"] } },
  });
  expect(
    registry.columns.map(({ name }) => {
      return name;
    }),
  ).toEqual(["county", "cases", "tags"]);
  expect(registry.columns[2]).toMatchObject({
    id: saved.registry.columns[2]?.id,
    isArray: true,
    dataType: saved.registry.columns[2]?.dataType,
  });
  expect(changes).toEqual([]);
});
