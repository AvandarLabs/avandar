/** Comparing legacy result filters and converted filters on real DuckDB rows. */
import { isDeepStrictEqual } from "node:util";
import { DuckDBTypeId } from "@duckdb/node-api";
import { describe, expect, it } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { applyFiltersToSql } from "$/models/DataPage/filters/applyFiltersToSql/applyFiltersToSql";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { makeRuntimeColumnBindingsFromDataVizProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/makeSavedColumnBindingsFromDataVizProps/makeRuntimeColumnBindingsFromDataVizProps";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { makeLocalFilterColumnBindingsFromLocalFilters } from "@/views/DataPagesApp/DataPageFilterStateManager/makeLocalFilterColumnBindingsFromLocalFilters/makeLocalFilterColumnBindingsFromLocalFilters";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import { bindChartColumns } from "../../gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import { convertFilters } from "../convertFilters/convertFilters";
import { convertGadgetBlock } from "../convertGadgetBlock/convertGadgetBlock";
import { isSameAsFilteringResult } from "../isSameAsFilteringResult/isSameAsFilteringResult";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { DataPageFilterTarget } from "@/views/DataPagesApp/DataPageFilterStateManager/makeColumnBindingsFromDataPageFilters/makeColumnBindingsFromDataPageFilters";
import type { DuckDBConnection } from "@duckdb/node-api";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const FROM = `FROM "${A}"`;
const FIELDS = {
  datasets: { [A]: ["county", "cases", "id"], [B]: ["county", "beds"] },
  caseTypes: {},
};

const QUERIES = [
  { name: "plain columns", sql: `SELECT county, cases ${FROM}` },
  { name: "group by field", sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY county` },
  { name: "group by position", sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY 1` },
  { name: "group by another name", columnName: "place", sql: `SELECT county AS place, sum(cases) AS c ${FROM} GROUP BY place` },
  { name: "join", sql: `SELECT a.county, b.beds ${FROM} a JOIN "${B}" b ON a.county = b.county` },
  { name: "limit", sql: `SELECT county, cases ${FROM} ORDER BY id LIMIT 2` },
  { name: "window", sql: `SELECT county, row_number() OVER (ORDER BY id) AS n ${FROM}` },
  { name: "share", sql: `SELECT county, sum(cases) / sum(sum(cases)) OVER () AS share ${FROM} GROUP BY 1` },
  { name: "common table expression", sql: `WITH k AS (SELECT county, cases ${FROM}) SELECT county, cases FROM k` },
  { name: "union", sql: `SELECT county, cases ${FROM} UNION ALL SELECT county, cases ${FROM}` },
  { name: "distinct", sql: `SELECT DISTINCT county, cases ${FROM}` },
  { name: "distinct on", sql: `SELECT DISTINCT ON (county) county, cases ${FROM} ORDER BY county, id` },
  { name: "having", sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY 1 HAVING sum(cases) > 3` },
  { name: "group by all", sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY ALL` },
];

const FALLBACKS = [
  { name: "two statements", sql: `SELECT 1; SELECT county, sum(cases) AS c ${FROM} GROUP BY 1` },
  { name: "parenthesized WITH", sql: `(WITH k AS (SELECT county, cases ${FROM}) SELECT county, sum(cases) AS c FROM k GROUP BY 1)` },
  { name: "schema-qualified table", sql: `SELECT county, sum(cases) AS c FROM main."${A}" GROUP BY 1` },
];

async function _seed(connection: DuckDBConnection): Promise<void> {
  await connection.run(`CREATE TABLE "${A}" AS SELECT * FROM (VALUES
    ('Alpine', 6, 1), ('Kern', 5, 2), ('Alpine', 1, 3),
    ('Kern', 5, 4), ('Mono', 3, 5), ('Kern', 2, 6), (NULL, 4, 7)
  ) t(county, cases, id)`);
  await connection.run(`CREATE TABLE "${B}" AS SELECT * FROM (VALUES
    ('Kern', 8), ('Alpine', 3), ('Mono', 7)
  ) t(county, beds)`);
}

async function _rows(connection: DuckDBConnection, sql: string): Promise<string[]> {
  const reader = await connection.runAndReadAll(sql);
  return reader.getRowsJson().map((row) => JSON.stringify(row)).sort();
}

async function _compare(connection: DuckDBConnection, sql: string, columnName: string) {
  const { earlierStatements, lastStatement } = GadgetSql.splitLastStatement(sql);
  const oldFiltered = applyDataPageFiltersToSql({
    sql: lastStatement,
    filters: [{ filterId: "county", label: "County", columnName, operator: "equals", value: "Kern" }],
  });
  const converted = applyFiltersToSql({
    sql,
    filters: [{ filterId: "county", label: "County", target: { datasetId: A, columnName: "county" }, test: { in: ["Kern"] } }],
    fields: FIELDS,
    resultColumns: [columnName],
  });
  expect(converted.status).toBe("applied");
  if (converted.status !== "applied") {
    throw new Error("Expected a filtered query");
  }
  return {
    oldRows: await _rows(connection, `${earlierStatements}${oldFiltered}`),
    newRows: await _rows(connection, converted.sql),
  };
}

async function _discoverChartBindings(
  connection: DuckDBConnection,
  sql: string,
  previous?: QueryResultColumnBindings.Registry,
): Promise<QueryResultColumnBindings.T> {
  const columns = await _discoverResultColumns(connection, sql);
  return reconcileQueryResultColumnBindings({
    columns, previous, scopeKey: "chart", sqlKey: sql,
    projections: makeProjectionDescriptorsFromSql({ sql, columns }),
  });
}

async function _discoverResultColumns(
  connection: DuckDBConnection,
  sql: string,
): Promise<QueryResult.Column[]> {
  const reader = await connection.runAndReadAll(sql);
  return reader.columnNames().map((name, index) => {
    const type = reader.columnTypeId(index);
    return {
      name,
      dataType: type === DuckDBTypeId.BIGINT || type === DuckDBTypeId.INTEGER ? "bigint" : "varchar",
      ...(type === DuckDBTypeId.LIST ? { isArray: true } : {}),
    };
  });
}

function _legacyChart(sql: string, id: string) {
  const props = {
    id, nlQuery: { rawSql: sql, prompt: "Cases by county", generations: [] },
    vizType: "table", vizConfig: { vizType: "table" },
    columnBindingVersion: 0, localFilters: [],
    globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
  } satisfies DataVizPBlockProps & { id: string };
  return { props, block: _convertChartBlock(props) };
}

function _convertChartBlock(props: DataVizPBlockProps & { id: string }): DataPageDocument.GadgetBlock {
  const { block } = convertGadgetBlock({ block: { type: "DataViz", props }, getId: () => props.id });
  if (!block) {
    throw new Error("Expected a converted chart");
  }
  return block;
}

function _readFilteredChart(options: Readonly<{
  block: DataPageDocument.GadgetBlock;
  filters: readonly DataPageDocument.Filter[];
  fields: SourceFields;
  resultColumns?: readonly string[];
}>): { sql: string; targets: DataPageDocument.FieldTarget[] } {
  const { block, filters, fields, resultColumns } = options;
  const settings = block.settings as ChartGadgetSettings;
  const choices = FilterChoices.fromDefaults([...filters, ...(block.ownFilters ?? [])]);
  const { applied } = BlockFilterScope.get({ block, filters, choices, fields });
  const result = applyFiltersToSql({ sql: settings.query.sql, filters: applied, fields, resultColumns });
  if (result.status !== "applied") {
    throw new Error("Expected an executable converted query");
  }
  return { sql: result.sql, targets: applied.map(({ target }) => target) };
}

describe("filter conversion on seeded rows", () => {
  it("reports each chart where the page filter also narrows another source field", async () => {
    await withDuckDb(async (connection) => {
      await connection.run(`CREATE TABLE "${A}" AS SELECT * FROM (VALUES
        (1, 'Kern', 'Alpine'), (2, 'Alpine', 'Kern'), (3, 'Kern', 'Kern')
      ) t(id, home_county, work_county)`);
      const fields = { datasets: { [A]: ["id", "home_county", "work_county"] }, caseTypes: {} };
      const home = _legacyChart(`SELECT id, home_county AS place ${FROM}`, "home");
      const work = _legacyChart(`SELECT id, work_county AS place ${FROM}`, "work");
      const { filters, chartChanges, changes } = convertFilters({
        charts: [home, work], fields,
        filterBlocks: [{ type: "Filter", props: {
          id: "control", filterId: "place", label: "County", columnName: "place",
          mode: "select_single", optionsRaw: "Kern, Alpine", defaultValue: "Kern",
        } }],
      });
      for (const { props, block } of [home, work]) {
        const legacy = applyDataPageFiltersToSql({
          sql: props.nlQuery.rawSql,
          filters: [{ filterId: "place", label: "County", columnName: "place", operator: "equals", value: "Kern" }],
        });
        expect(await _rows(connection, legacy)).toEqual([block.id === "home" ? '[1,"Kern"]' : '[2,"Kern"]', '[3,"Kern"]']);
        const converted = _readFilteredChart({ block: { ...block, ...chartChanges.get(block.id) }, filters, fields });
        expect(converted.targets).toEqual(["home_county", "work_county"].map((columnName) => ({ datasetId: A, columnName })));
        expect(await _rows(connection, converted.sql)).toEqual(['[3,"Kern"]']);
      }
      expect(changes.filter(({ kind }) => kind === "numbers_may_change")).toEqual([
        { blockId: "home", kind: "numbers_may_change", detail: expect.stringMatching(/also filters.*work_county/i) },
        { blockId: "work", kind: "numbers_may_change", detail: expect.stringMatching(/also filters.*home_county/i) },
      ]);
    });
  });

  it.each([
    { location: "page", path: "source", sql: `SELECT county ${FROM}`, mode: "select_single", defaultValue: "Kern", value: "Kern", expected: '["Kern"]' },
    { location: "own", path: "result", sql: `SELECT county FROM main."${A}"`, mode: "select_multi", defaultValue: '[" Kern "]', value: [" Kern "], expected: '[" Kern "]' },
  ] as const)("reports trim-dependent $location select matches when filtering the $path", async ({
    location, path, sql, mode, defaultValue, value, expected,
  }) => {
    await withDuckDb(async (connection) => {
      await connection.run(`CREATE TABLE "${A}" AS SELECT * FROM (VALUES
        ('Kern'), (' Kern '), ('Kern County'), ('Alpine')
      ) t(county)`);
      const filter = { id: "county", label: "County", mode, optionsRaw: "", defaultValue };
      const schema = await _discoverChartBindings(connection, sql);
      const props = {
        ..._legacyChart(sql, "chart").props,
        columnBindingVersion: 1 as const, columnBindings: schema.registry, globalFilterTargets: {},
        localFilters: location === "own" ? [{ ...filter, columnId: schema.columns[0]!.id }] : [],
      };
      const block = _convertChartBlock(props);
      const { filters, chartChanges, changes } = convertFilters({
        charts: [{ block, props }], fields: FIELDS,
        filterBlocks: location === "page" ? [{ type: "Filter", props: { ...filter, filterId: "county", columnName: "county" } }] : [],
      });
      const legacy = applyDataPageFiltersToSql({
        sql, filters: [{ filterId: "county", label: "County", columnName: "county", operator: mode === "select_multi" ? "in" : "equals", value }],
      });
      expect(GadgetSql.canFilterSourceRows(sql)).toBe(path === "source");
      expect(await _rows(connection, legacy)).toEqual([expected]);
      const converted = _readFilteredChart({ block: { ...block, ...chartChanges.get(block.id) }, filters, fields: FIELDS, resultColumns: ["county"] });
      expect(await _rows(connection, converted.sql)).toEqual(['[" Kern "]', '["Kern"]']);
      expect(changes).toContainEqual({ blockId: "chart", kind: "filter_text_pattern", detail: expect.stringMatching(/County.*leading and trailing spaces/i) });
    });
  });

  it("keeps customized chart slots bound after fixing a computed filter in SQL", async () => {
    await withDuckDb(async (connection) => {
      await _seed(connection);
      const sql = `SELECT county, cases, cases * 2 AS adjusted ${FROM}`;
      const columns = await _discoverResultColumns(connection, sql);
      const { vizConfig, registry } = bindChartColumns({
        blockId: "chart", columns,
        settings: { query: { sql }, columns: { keyedBy: "columnName", vizConfig: {
          vizType: "bar", layout: "group", xAxisKey: "county",
          series: [{ key: "adjusted", label: "Adjusted cases", color: "orange", renderAs: "bar" }],
        } } },
      });
      const props = {
        ..._legacyChart(sql, "chart").props,
        vizType: "bar" as const, vizConfig, columnBindingVersion: 1 as const,
        columnBindings: registry, globalFilterTargets: {},
        localFilters: [{
          id: "adjusted", label: "Adjusted", columnId: registry.columns.find(({ name }) => name === "adjusted")!.id,
          mode: "select_single" as const, optionsRaw: "", defaultValue: "10",
        }],
      };
      const block = _convertChartBlock(props);
      const { chartChanges } = convertFilters({ charts: [{ block, props }], filterBlocks: [], fields: FIELDS });
      const settings = chartChanges.get(block.id)?.settings as ChartGadgetSettings;
      expect(settings.query.sql).toContain('"adjusted" = \'10\'');
      const wrappedColumns = await _discoverResultColumns(connection, settings.query.sql);
      const rebound = bindChartColumns({ blockId: block.id, columns: wrappedColumns, settings });
      expect(rebound.columns.map(({ id }) => id)).toEqual(registry.columns.map(({ id }) => id));
      expect(rebound.vizConfig).toEqual(vizConfig);
      expect(await _rows(connection, settings.query.sql)).toEqual(['["Kern",5,10]', '["Kern",5,10]']);
    });
  });

  it("reports and clears bindings when a fixed wrapper has an unpredictable result shape", async () => {
    await withDuckDb(async (connection) => {
      await _seed(connection);
      const sql = `SELECT county, cases * 2 AS adjusted, cases + 1 ${FROM}`;
      const columns = await _discoverResultColumns(connection, sql);
      const { vizConfig, registry } = bindChartColumns({
        blockId: "chart", columns,
        settings: { query: { sql }, columns: { keyedBy: "columnName", vizConfig: {
          vizType: "bar", layout: "group", xAxisKey: "county",
          series: [{ key: "adjusted", label: "Adjusted", color: "orange", renderAs: "bar" }],
        } } },
      });
      const props = { ..._legacyChart(sql, "chart").props, vizType: "bar" as const, vizConfig,
        columnBindingVersion: 1 as const, columnBindings: registry, globalFilterTargets: {},
        localFilters: [{ id: "adjusted", label: "Adjusted", columnId: registry.columns.find(({ name }) => name === "adjusted")!.id,
          mode: "select_single" as const, optionsRaw: "", defaultValue: "10" }] };
      const block = _convertChartBlock(props);
      const { chartChanges, changes } = convertFilters({ charts: [{ block, props }], filterBlocks: [], fields: FIELDS });
      const settings = chartChanges.get(block.id)?.settings as ChartGadgetSettings;
      expect(changes).toContainEqual({ blockId: "chart", kind: "chart_bindings_cleared", detail: expect.any(String) });
      expect(JSON.stringify(changes.filter(({ kind }) => kind === "chart_bindings_cleared"))).not.toContain("adjusted");
      expect(settings.columns).toMatchObject({ registry: { sqlKey: "", columns: [] } });
      expect(JSON.stringify(settings.columns)).not.toContain(sql);
      const rebound = bindChartColumns({ blockId: block.id, columns: await _discoverResultColumns(connection, settings.query.sql), settings });
      expect(rebound.columns.map(({ id }) => id)).not.toEqual(registry.columns.map(({ id }) => id));
      expect(await _rows(connection, settings.query.sql)).toEqual(['["Kern",10,6]', '["Kern",10,6]']);
    });
  });

  it.each([
    { edit: "renamed", projection: "tags AS new_tags" },
    { edit: "duplicated", projection: "tags AS old_tags, tags AS copy_tags" },
    { edit: "duplicated with a saved period", projection: "tags AS old_tags, tags AS copy_tags", bucketGrain: "month" as const },
  ])("discards a stale bound local list filter when its projection is $edit", async ({ projection, bucketGrain }) => {
    await withDuckDb(async (connection) => {
      await connection.run(`CREATE TABLE "${A}" AS SELECT * FROM (VALUES (['Kern']), (['Alpine'])) t(tags)`);
      const oldSql = `SELECT tags AS old_tags FROM main."${A}"`;
      const sql = `SELECT ${projection} FROM main."${A}"`;
      const previous = await _discoverChartBindings(connection, oldSql);
      const previousRegistry = bucketGrain ? {
        ...previous.registry,
        columns: previous.registry.columns.map((column) => ({ ...column, bucketGrain })),
      } : previous.registry;
      const current = await _discoverChartBindings(connection, sql, previousRegistry);
      expect(current.columns[0]?.id).toBe(previous.columns[0]?.id);
      const localFilters = [{ id: "tags", label: "Tags", columnId: previous.columns[0]!.id,
        mode: "contains" as const, optionsRaw: "", defaultValue: "Kern" }];
      const legacy = makeLocalFilterColumnBindingsFromLocalFilters({ filters: localFilters, columns: current.columns, valuesById: { tags: "Kern" } });
      expect(legacy.issues).toEqual([{ target: "tags", reason: "unsupported" }]);
      expect(legacy.resolvedFilters).toEqual([]);
      const props = { ..._legacyChart(sql, "chart").props, columnBindingVersion: 1 as const,
        columnBindings: previousRegistry, localFilters, globalFilterTargets: {} };
      const block = _convertChartBlock(props);
      const { chartChanges, changes } = convertFilters({ charts: [{ block, props }], filterBlocks: [], fields: { datasets: { [A]: ["tags"] }, caseTypes: {} } });
      expect(changes).toContainEqual({ blockId: "chart", kind: "filter_removed", detail: expect.stringMatching(/Tags.*list/i) });
      const converted = { ...block, ...chartChanges.get(block.id) };
      expect(await _rows(connection, (converted.settings as ChartGadgetSettings).query.sql)).toEqual(await _rows(connection, sql));
    });
  });

  it("discards a bound local list filter without fixing it in the chart query", async () => {
    await withDuckDb(async (connection) => {
      await _seed(connection);
      const sql = `SELECT list_value(county) AS tags ${FROM}`;
      const schema = await _discoverChartBindings(connection, sql);
      const localFilters = [{ id: "tags", label: "Tags", columnId: schema.columns[0]!.id,
        mode: "contains" as const, optionsRaw: "", defaultValue: "Kern" }];
      const props = { ..._legacyChart(sql, "chart").props, columnBindingVersion: 1 as const,
        columnBindings: schema.registry, localFilters, globalFilterTargets: {} };
      const block = _convertChartBlock(props);
      const legacy = makeLocalFilterColumnBindingsFromLocalFilters({
        filters: localFilters, columns: schema.columns, valuesById: { tags: "Kern" },
      });
      expect(legacy.issues).toEqual([{ target: "tags", reason: "unsupported" }]);
      expect(legacy.resolvedFilters).toEqual([]);
      const { chartChanges, changes } = convertFilters({ charts: [{ block, props }], filterBlocks: [], fields: FIELDS });
      expect(changes).toContainEqual({ blockId: "chart", kind: "filter_removed", detail: expect.stringMatching(/Tags.*list/i) });
      expect(chartChanges.get(block.id)).toBeUndefined();
      const converted = _readFilteredChart({ block: { ...block, ...chartChanges.get(block.id) }, filters: [], fields: FIELDS });
      expect(await _rows(connection, converted.sql)).toEqual(await _rows(connection, sql));
    });
  });

  it("retains rows for equivalent source predicates and detects limit, window, and share differences", async () => {
    await withDuckDb(async (connection) => {
      await _seed(connection);
      const differences: string[] = [];
      for (const { name, sql, columnName = "county" } of QUERIES) {
        const { oldRows, newRows } = await _compare(connection, sql, columnName);
        if (isSameAsFilteringResult({ sql, columnName })) {
          expect(newRows, name).toEqual(oldRows);
        } else if (!isDeepStrictEqual(oldRows, newRows)) {
          differences.push(name);
        }
      }
      console.info("Converted filter changed rows for", differences.join(", "));
      expect(differences).toEqual(expect.arrayContaining(["limit", "window", "share"]));
    });
  });

  it("retains window ranks when a fixed predicate wraps a result-filtered CTE", async () => {
    await withDuckDb(async (connection) => {
      await _seed(connection);
      const sql = `WITH "${A}" AS (SELECT * FROM "${A}")
        SELECT county, row_number() OVER (ORDER BY id) AS n,
          CASE WHEN id = 4 THEN 'Excluded' ELSE 'Observed' END AS tag
        FROM "${A}"`;
      const county = {
        id: "county-control", filterId: "county", label: "County", columnName: "county",
        mode: "select_single", optionsRaw: "", defaultValue: "Kern",
      };
      const tag = {
        id: "tag", label: "Tag", columnName: "tag", mode: "select_single" as const,
        optionsRaw: "", defaultValue: "Observed",
      };
      const { filters, chartChanges } = convertFilters({
        fields: FIELDS,
        filterBlocks: [{ type: "Filter", props: county }],
        charts: [{
          block: {
            id: "chart", type: "gadget", kind: "chart",
            settings: { query: { sql }, columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } } },
          },
          props: {
            nlQuery: { rawSql: sql, prompt: "", generations: [] },
            columnBindingVersion: 0, vizType: "table", vizConfig: { vizType: "table" },
            globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
            localFilters: [tag],
          },
        }],
      });
      expect(filters).toMatchObject([{ id: "county", targets: [{ datasetId: A, columnName: "county" }] }]);
      const settings = chartChanges.get("chart")?.settings as { query: { sql: string } };
      const converted = applyFiltersToSql({
        sql: settings.query.sql,
        filters: [{ filterId: "county", label: "County", target: { datasetId: A, columnName: "county" }, test: { in: ["Kern"] } }],
        fields: FIELDS,
        resultColumns: ["county", "n", "tag"],
      });
      if (converted.status !== "applied") {
        throw new Error("Expected an applied county filter");
      }
      const oldSql = applyDataPageFiltersToSql({
        sql,
        filters: [
          { filterId: "county", label: "County", columnName: "county", operator: "equals", value: "Kern" },
          { filterId: "tag", label: "Tag", columnName: "tag", operator: "equals", value: "Observed" },
        ],
      });
      const oldRows = await _rows(connection, oldSql);
      expect(oldRows).toEqual(['["Kern","2","Observed"]', '["Kern","6","Observed"]']);
      expect(await _rows(connection, converted.sql)).toEqual(oldRows);
    });
  });

  it.each([
    { oldColumn: "cases", sql: `SELECT county ${FROM}`, wasUnresolved: true, rows: 3 },
    { oldColumn: "county", sql: `SELECT county AS region ${FROM}`, wasUnresolved: false, rows: 3 },
    { oldColumn: "county", sql: `SELECT cases AS place ${FROM}`, wasUnresolved: false, rows: 7 },
  ])("matches legacy filtering after an edit to $sql", async ({ oldColumn, sql, wasUnresolved, rows }) => {
    await withDuckDb(async (connection) => {
      await _seed(connection);
      const previous = await _discoverChartBindings(connection, `SELECT ${oldColumn} AS place ${FROM}`);
      const column = previous.columns[0];
      if (!column) {
        throw new Error("Expected a column in the original chart");
      }
      const target: DataPageFilterTarget = wasUnresolved
        ? { kind: "unresolved", columnName: "County", reason: "missing" }
        : { kind: "columnId", columnId: column.id, authoringColumnName: "County" };
      const props: DataVizPBlockProps = {
        nlQuery: { rawSql: sql, prompt: "", generations: [] },
        columnBindingVersion: 1, vizType: "table", vizConfig: { vizType: "table" },
        columnBindings: previous.registry,
        globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
        globalFilterTargets: { county: target }, localFilters: [],
      };
      const current = await _discoverChartBindings(connection, sql, previous.registry);
      const runtime = makeRuntimeColumnBindingsFromDataVizProps({
        props, schema: current,
        filters: [{ filterId: "county", label: "County", columnName: "County", operator: "equals", value: "Kern" }],
      });
      const legacy = applyDataPageFiltersToSql({ sql, filters: runtime.global.resolvedFilters });
      const { filters } = convertFilters({
        fields: FIELDS,
        filterBlocks: [{
          type: "Filter",
          props: { id: "control", filterId: "county", label: "County", columnName: "County", mode: "select_single", optionsRaw: "", defaultValue: "Kern" },
        }],
        charts: [{
          props,
          block: {
            id: "chart", type: "gadget", kind: "chart",
            settings: { query: { sql }, columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } } },
          },
        }],
      });
      const converted = applyFiltersToSql({
        sql, fields: FIELDS, resultColumns: current.columns.map(({ name }) => name),
        filters: filters.flatMap(({ id, label, targets }) => targets.map((field) => ({
          filterId: id, label, target: field, test: { in: ["Kern"] },
        }))),
      });
      if (converted.status !== "applied") {
        throw new Error("Expected an executable converted query");
      }
      const oldRows = await _rows(connection, legacy);
      expect(oldRows).toHaveLength(rows);
      expect(await _rows(connection, converted.sql)).toEqual(oldRows);
    });
  });

  it.each(FALLBACKS)("retains the same result-filtered rows for $name", async ({ sql }) => {
    await withDuckDb(async (connection) => {
      await _seed(connection);
      expect(GadgetSql.canFilterSourceRows(sql)).toBe(false);
      expect(isSameAsFilteringResult({ sql, columnName: "county" })).toBe(true);
      const { oldRows, newRows } = await _compare(connection, sql, "county");
      expect(oldRows).toHaveLength(1);
      expect(newRows).toEqual(oldRows);
    });
  });
});
