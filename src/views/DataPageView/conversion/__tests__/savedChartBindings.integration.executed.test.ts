/** Checks that converted chart settings bind to the columns DuckDB returns. */

import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { assert, expect } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { bindChartColumns } from "../../gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import { convertAvaPageConfig } from "../convertAvaPageConfig";
import { convertFilters } from "../convertFilters/convertFilters";
import { makeChart, makeConfig, makeFilter, UI_BAR } from "../fixtures/makeAvaPageConfigs";
import {
  A,
  FIELDS,
  FROM,
  discoverResultColumns,
  itWithDuckDb as it,
  legacyChart,
  rows,
  seed,
} from "./sameNumbersFixtures";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { DuckDBConnection } from "@duckdb/node-api";

async function _saveBar({
  connection,
  sql,
  axis,
  series,
}: Readonly<{
  connection: DuckDBConnection;
  sql: string;
  axis: string;
  series: string;
}>) {
  return bindChartColumns({
    blockId: "chart",
    columns: await discoverResultColumns({ connection, sql }),
    settings: {
      query: { sql },
      columns: {
        keyedBy: "columnName",
        vizConfig: {
          ...UI_BAR,
          xAxisKey: axis,
          series: [{ key: series, renderAs: "bar" }],
        },
      },
    },
  });
}

function _convert(
  content: Parameters<typeof makeConfig>[0]["content"],
  fields = FIELDS,
) {
  const config = makeConfig({ version: 5, content });
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  const [block] = DataPageDocument.getGadgetBlocks(result.document);
  assert(block);
  const settings = block.settings as ChartGadgetSettings;
  assert(settings.columns.keyedBy === "columnId");
  return { ...result, block, settings, registry: settings.columns.registry };
}

async function _getUi({
  connection,
  settings,
}: Readonly<{ connection: DuckDBConnection; settings: ChartGadgetSettings }>) {
  const rebound = bindChartColumns({
    blockId: "chart",
    settings,
    columns: await discoverResultColumns({ connection, sql: settings.query.sql }),
  });
  return AvaVizConfigs.toUiVizConfig({
    config: rebound.vizConfig,
    columns: rebound.columns,
  });
}

it.for([
  { projection: "county AS old_alias, cases, id", current: "county AS new_alias, cases", axis: "old_alias", currentAxis: "new_alias", series: "cases", group: "" },
  { projection: "county, sum(cases) AS total", current: "county, sum(cases) AS total", axis: "county", currentAxis: "county", series: "total", group: " GROUP BY county" },
  { projection: "county, sum(cases)", current: "county, sum(cases)", axis: "county", currentAxis: "county", series: "sum(cases)", group: " GROUP BY county" },
  { projection: "county AS place, cases AS total", current: "county AS total, cases AS place", axis: "place", currentAxis: "total", series: "total", currentSeries: "place", group: "" },
  { projection: "county, sum(cases) AS total, min(id) AS lowest", current: "county, sum(cases) AS total", axis: "county", currentAxis: "county", series: "total", group: " GROUP BY county", fixed: "7" },
])("retains drawing bindings after editing $projection", async (test, { connection }) => {
  await seed(connection);
  const oldSql = `SELECT ${test.projection} ${FROM} WHERE id > 190120${test.group}`;
  const sql = `SELECT ${test.current} ${FROM} WHERE id > 2${test.group}`;
  const saved = await _saveBar({ connection, sql: oldSql, axis: test.axis, series: test.series });
  const content = [makeChart({
    rawSql: sql,
    vizConfig: saved.vizConfig,
    columnBindings: {
      ...saved.registry,
      historical: "private_registry_field",
      columns: saved.registry.columns.map((column) => {
        return { ...column, bucketGrain: "month", expressionKey: "private_expression", historical: "private_column_field" };
      }),
    },
  }), ...(test.fixed ? [makeFilter({ columnName: "total", label: "Total", defaultValue: test.fixed })] : [])];
  const { block, settings, registry, changes, document } = _convert(content);
  expect(registry.sqlKey).toBe(settings.query.sql);
  const [axis, series] = saved.registry.columns;
  expect(registry.columns).toEqual([
    { id: axis?.id, name: test.currentAxis, dataType: axis?.dataType, expressionKey: axis?.sqlExpressionKey, sqlExpressionKey: axis?.sqlExpressionKey },
    { id: series?.id, name: test.currentSeries ?? test.series, dataType: series?.dataType, expressionKey: series?.sqlExpressionKey, sqlExpressionKey: series?.sqlExpressionKey },
  ]);
  expect(changes.map(({ kind }) => kind)).not.toContain("chart_bindings_cleared");
  const stored = JSON.stringify({ block, changes });
  expect(stored).not.toMatch(/old_alias|190120|private_/);
  expect(_convert(content).document).toEqual(document);
  const ui = await _getUi({ connection, settings });
  expect(ui.issues).toEqual([]);
  expect(ui.config).toMatchObject({ xAxisKey: test.currentAxis, series: [{ key: test.currentSeries ?? test.series }] });
  if (test.fixed) {
    expect(await rows({ connection, sql: settings.query.sql })).toEqual(['["Kern","7"]']);
    expect(changes.map(({ kind }) => kind)).toContain("filter_kept_in_query");
  }
});

it.for([
  { sql: `SELECT id AS place, cases ${FROM}`, kept: ["cases"], missing: ["xAxisKey"] },
  { sql: `SELECT upper(county) AS place, cases ${FROM}`, kept: [], missing: ["xAxisKey", "series.0.key"] },
])("reports only drawing columns lost by $sql", async ({ sql, kept, missing }, { connection }) => {
  await seed(connection);
  const saved = await _saveBar({ connection, sql: `SELECT county AS place, cases ${FROM}`, axis: "place", series: "cases" });
  const { settings, registry, changes } = _convert([makeChart({ rawSql: sql, vizConfig: saved.vizConfig, columnBindings: saved.registry })]);
  expect(registry.columns.map(({ name }) => name)).toEqual(kept);
  expect(changes).toEqual([{ blockId: "chart", kind: "chart_bindings_cleared", detail: expect.any(String) }]);
  expect(changes[0]?.detail).not.toContain("place");
  expect((await _getUi({ connection, settings })).issues.map(({ target }) => target)).toEqual(missing);
});

it("keeps only exported wildcard fields and preserves their saved list marker", async ({ connection }) => {
  await seed(connection);
  await connection.run(`ALTER TABLE "${A}" ADD COLUMN tags VARCHAR[] DEFAULT ['test']`);
  const saved = await _saveBar({
    connection, sql: `SELECT county, cases, tags, id ${FROM}`, axis: "county", series: "cases",
  });
  const { registry, changes } = _convert(
    [makeChart({ rawSql: `SELECT * ${FROM}`, vizConfig: saved.vizConfig, columnBindings: saved.registry })],
    { ...FIELDS, datasets: { [A]: ["county", "cases", "tags"] } },
  );
  expect(registry.columns.map(({ name }) => name)).toEqual(["county", "cases", "tags"]);
  expect(registry.columns[2]).toMatchObject({ id: saved.registry.columns[2]?.id, isArray: true, dataType: saved.registry.columns[2]?.dataType });
  expect(changes).toEqual([]);
});

it.for(["; -- by place\n", " ; ; ;"])("keeps current opaque bindings with ending %j", async (ending, { connection }) => {
  await seed(connection);
  const baseSql = `SELECT upper(county) AS place, cases ${FROM}`;
  const sql = baseSql + ending;
  const saved = await _saveBar({ connection, sql: baseSql, axis: "place", series: "cases" });
  const { block, settings, registry, changes } = _convert([makeChart({
    rawSql: sql, vizConfig: saved.vizConfig, columnBindings: { ...saved.registry, sqlKey: normalizeSqlForSubquery(sql) },
  })]);
  expect(changes).toEqual([]);
  expect(registry.columns).toEqual(saved.registry.columns);
  expect(ChartGadgetDescriptor.open(block.settings)?.toPublished()).toMatchObject({ columns: { registry } });
  expect((await _getUi({ connection, settings })).issues).toEqual([]);
});

it.for([
  { projection: "upper(county) AS place, sum(cases)", series: "sum(cases)", group: " GROUP BY county" },
  { projection: "upper(county) AS place, cases + 1", series: "(cases + 1)" },
  { projection: "* EXCLUDE (id), upper(county) AS place", series: "cases" },
  { projection: "*, upper(county) AS place", series: "cases", incompleteExport: true },
])("keeps every saved ID when fixing a filter on $projection", async (test, { connection }) => {
  await seed(connection);
  const sql = `SELECT ${test.projection} ${FROM}${test.group ?? ""}`;
  const saved = await _saveBar({ connection, sql, axis: "place", series: test.series });
  const { registry, settings, changes } = _convert([
    makeChart({ rawSql: sql, vizConfig: saved.vizConfig, columnBindings: saved.registry }),
    makeFilter({ columnName: "place", label: "Place", defaultValue: "KERN" }),
  ], test.incompleteExport ? { ...FIELDS, datasets: { [A]: ["county", "cases"] } } : FIELDS);
  expect(settings.query.sql).toContain("\"place\" = 'KERN'");
  expect(changes.map(({ kind }) => kind)).not.toContain("chart_bindings_cleared");
  expect(registry.columns).toEqual(saved.registry.columns);
  expect((await _getUi({ connection, settings })).issues).toEqual([]);
});

it("does not rekey another query's registry while fixing a filter", async ({ connection }) => {
  await seed(connection);
  const sql = `SELECT upper(county) AS place, cases ${FROM}`;
  const { registry, vizConfig } = await _saveBar({
    connection,
    sql,
    axis: "place",
    series: "cases",
  });
  const { props, block } = legacyChart({ id: "chart", sql });
  const current = {
    ...props,
    vizConfig,
    columnBindingVersion: 1 as const,
    columnBindings: registry,
    globalFilterTargets: {},
  };
  const staleBlock: DataPageDocument.GadgetBlock = {
    ...block,
    settings: {
      query: { sql },
      columns: {
        keyedBy: "columnId",
        vizConfig,
        registry: { ...registry, sqlKey: "SELECT 1", columns: [...registry.columns] },
      },
    },
  };
  const { changes, chartChanges } = convertFilters({
    charts: [{ block: staleBlock, props: current }],
    filterBlocks: [makeFilter({ columnName: "place", defaultValue: "KERN" })],
    fields: FIELDS,
  });
  expect(chartChanges.get("chart")?.settings).toMatchObject({
    query: { sql: expect.stringContaining(`"place" = 'KERN'`) },
    columns: { registry: { sqlKey: "", columns: [] } },
  });
  expect(changes).toContainEqual(expect.objectContaining({
    blockId: "chart", kind: "chart_bindings_cleared",
  }));
});
