/** Filter values, scope, and conflicts when a dashboard becomes a data page. */
import { describe, expect, it } from "vitest";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { makeSqlExpressionKeyFromColumnExpression } from "$/models/queries/QueryResultColumnBindings/makeSqlExpressionKeyFromColumnExpression";
import { convertFilters } from "./convertFilters";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { DataPageFilterTarget } from "@/views/DataPagesApp/DataPageFilterStateManager/makeColumnBindingsFromDataPageFilters/makeColumnBindingsFromDataPageFilters";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type {
  GlobalFilterSubscription,
  LegacyLocalFilter,
} from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { Props as FilterProps } from "@/views/DataPagesApp/AvaPage/pblocks/FilterPBlock/FilterPBlock";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const FIELDS = { datasets: { [A]: ["county", "day", "month", "cases"], [B]: ["County"] }, caseTypes: {} };
const CASES_COUNTY = { datasetId: A, columnName: "county" };
const SQL = `SELECT "county", sum("cases") AS c FROM "${A}" GROUP BY 1`;

function _filter(props: Partial<FilterProps> = {}): GenericBlock {
  return {
    type: "Filter",
    props: {
      id: `block-${props.label ?? props.filterId ?? "county"}`,
      filterId: "county",
      label: "County",
      columnName: "county",
      mode: "select_single",
      optionsRaw: "",
      defaultValue: "",
      ...props,
    },
  };
}

function _own(props: Partial<LegacyLocalFilter> = {}): LegacyLocalFilter {
  return {
    id: "own",
    label: "Local county",
    columnName: "county",
    mode: "select_single",
    optionsRaw: "",
    defaultValue: "",
    ...props,
  };
}

function _follow(...subscribedFilterIds: string[]): GlobalFilterSubscription {
  return { mode: "selected", subscribedFilterIds };
}

function _chart({
  id = "c",
  sql = SQL,
  name,
  localFilters = [],
  subscription = { mode: "all", subscribedFilterIds: [] },
}: {
  id?: string;
  sql?: string;
  name?: string;
  localFilters?: readonly LegacyLocalFilter[];
  subscription?: GlobalFilterSubscription;
} = {}): { block: DataPageDocument.GadgetBlock; props: DataVizPBlockProps } {
  return {
    block: {
      type: "gadget", kind: "chart", id, height: 420, ...(name ? { name } : {}), hideName: true,
      settings: { query: { sql, ...(name ? { question: name } : {}) }, columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } } },
    },
    props: {
      nlQuery: { rawSql: sql, prompt: name ?? "", generations: [] },
      vizType: "table",
      vizConfig: { vizType: "table" },
      columnBindingVersion: 0,
      localFilters,
      globalFilterSubscription: subscription,
    },
  };
}

function _chartWithGlobalTarget(
  target: DataPageFilterTarget,
  columnName: string,
  id = "bound-chart",
) {
  const sql = `SELECT county AS "${columnName}" FROM "${A}"`;
  const { block, props } = _chart({ id, sql });
  return {
    block,
    props: {
      ...props,
      columnBindingVersion: 1 as const,
      columnBindings: {
        version: 1 as const,
        scopeKey: id,
        sqlKey: sql,
        columns: [
          { id: "county-id" as QueryColumn.Id, name: columnName, dataType: "varchar" as const },
        ],
      },
      globalFilterTargets: { county: target },
      localFilters: [],
    },
  };
}

function _chartWithStaleTarget({
  target,
  oldColumn = "county",
  currentSql,
  hasExpression = true,
}: {
  target: DataPageFilterTarget;
  oldColumn?: "county" | "month";
  currentSql: string;
  hasExpression?: boolean;
}) {
  const { props } = _chartWithGlobalTarget(target, "place");
  const { block } = _chart({ id: "stale-chart", sql: currentSql });
  const key = makeSqlExpressionKeyFromColumnExpression({ table: A, column: oldColumn });
  return {
    block,
    props: {
      ...props,
      nlQuery: { ...props.nlQuery, rawSql: currentSql },
      columnBindings: {
        ...props.columnBindings,
        sqlKey: `SELECT ${oldColumn} AS "place" FROM "${A}"`,
        columns: props.columnBindings.columns.map((column) => ({
          ...column,
          ...(hasExpression ? { expressionKey: key, sqlExpressionKey: key } : {}),
        })),
      },
    },
  };
}

function _convert(filterBlocks: GenericBlock[], charts = [_chart()]) {
  return convertFilters({ filterBlocks, charts, fields: FIELDS });
}

describe("convertFilters", () => {
  it("turns off a page filter for a chart that did not return the column", () => {
    const { filters, chartChanges, changes } = _convert(
      [_filter({ defaultValue: "Kern" })],
      [_chart({ id: "by-county" }), _chart({ id: "by-month", sql: `SELECT "month" FROM "${A}"` })],
    );
    expect(filters).toMatchObject([{ id: "county", targets: [CASES_COUNTY], defaults: ["Kern"] }]);
    expect(chartChanges.get("by-county")?.pageFilters).toBeUndefined();
    expect(chartChanges.get("by-month")?.pageFilters).toEqual({ except: ["county"] });
    expect(changes).toContainEqual({ blockId: "by-month", kind: "filter_turned_off", detail: expect.any(String) });
    expect(changes.filter(({ kind }) => kind === "filter_moved")).toHaveLength(1);
  });

  it("targets the original field when the chart renames it", () => {
    const { filters } = _convert(
      [_filter({ columnName: "Place" })],
      [_chart({ sql: `SELECT "county" AS "Place", count(*) FROM "${A}" GROUP BY 1` })],
    );
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
  });

  it("reports a lost page predicate when its other target gives a local filter precedence", () => {
    const { changes } = _convert([_filter({ columnName: "place", defaultValue: "Kern" })], [
      _chart({
        id: "by-county", sql: `SELECT county AS place, month FROM "${A}"`,
        localFilters: [_own({ label: "Local month", columnName: "month", defaultValue: "Kern" })],
      }),
      _chart({ id: "by-month", sql: `SELECT month AS place FROM "${A}"` }),
    ]);
    expect(changes).toContainEqual({ blockId: "by-county", kind: "numbers_may_change", detail: expect.stringContaining("County") });
  });

  it("follows a persisted global target ID after its result column is renamed", () => {
    const { filters, chartChanges } = _convert(
      [_filter({ columnName: "County", defaultValue: "Kern" })],
      [_chartWithGlobalTarget({
        kind: "columnId",
        columnId: "county-id" as QueryColumn.Id,
        authoringColumnName: "County",
      }, "place")],
    );
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
    expect(chartChanges.get("bound-chart")).toBeUndefined();
  });

  it("honors a persisted unresolved target while its authored column is unchanged", () => {
    const { chartChanges, changes } = _convert(
      [_filter({ defaultValue: "Kern" })],
      [
        _chart(),
        _chartWithGlobalTarget({ kind: "unresolved", columnName: "county", reason: "missing" }, "county"),
      ],
    );
    expect(chartChanges.get("bound-chart")?.pageFilters).toEqual({ except: ["county"] });
    expect(changes).toContainEqual({ blockId: "bound-chart", kind: "filter_turned_off", detail: expect.any(String) });
  });

  it("retries an unresolved authored name after the saved query changes", () => {
    const input = _chartWithStaleTarget({
      target: { kind: "unresolved", columnName: "County", reason: "missing" },
      oldColumn: "month",
      currentSql: `SELECT county FROM "${A}"`,
    });
    const { filters } = _convert([_filter({ columnName: "County", defaultValue: "Kern" })], [input]);
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY], defaults: ["Kern"] }]);
  });

  it("follows a stale saved column ID across a verified expression's rename", () => {
    const input = _chartWithStaleTarget({
      target: { kind: "columnId", columnId: "county-id" as QueryColumn.Id, authoringColumnName: "County" },
      currentSql: `SELECT county AS region FROM "${A}"`,
    });
    const { filters, changes } = _convert([_filter({ columnName: "County", defaultValue: "Kern" })], [input]);
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY], defaults: ["Kern"] }]);
    expect(changes.some(({ blockId, kind }) => blockId === input.block.id && kind === "numbers_may_change")).toBe(false);
  });

  it("turns off a stale ID when the old alias now selects a different expression", () => {
    const input = _chartWithStaleTarget({
      target: { kind: "columnId", columnId: "county-id" as QueryColumn.Id, authoringColumnName: "County" },
      currentSql: `SELECT month AS place FROM "${A}"`,
    });
    const { filters, chartChanges, changes } = _convert(
      [_filter({ columnName: "County", defaultValue: "Kern" })],
      [_chart(), input],
    );
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
    expect(chartChanges.get(input.block.id)?.pageFilters).toEqual({ except: ["county"] });
    expect(changes).toContainEqual({ blockId: input.block.id, kind: "filter_turned_off", detail: expect.any(String) });
  });

  it("reports a stale saved ID without expression evidence even when its old alias exists", () => {
    const input = _chartWithStaleTarget({
      target: { kind: "columnId", columnId: "county-id" as QueryColumn.Id, authoringColumnName: "County" },
      currentSql: `SELECT month AS place FROM "${A}"`,
      hasExpression: false,
    });
    const { filters, changes } = _convert([_filter({ columnName: "County", defaultValue: "Kern" })], [input]);
    expect(filters).toEqual([]);
    expect(changes).toContainEqual({
      blockId: input.block.id, kind: "numbers_may_change", detail: expect.stringMatching(/result columns/i),
    });
  });

  it("binds the new authored column after a filter name changes", () => {
    const { filters } = _convert(
      [_filter({ columnName: "place" })],
      [_chartWithGlobalTarget({
        kind: "unresolved", columnName: "county", reason: "missing",
      }, "place")],
    );
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
  });

  it("turns off a converted alias on a fallback chart whose known result never had that alias", () => {
    const { filters, chartChanges, changes } = _convert(
      [_filter({ columnName: "place", defaultValue: "Kern" })],
      [
        _chart({ id: "follows", sql: `SELECT county AS place FROM "${A}"` }),
        _chart({ id: "qualified", sql: `SELECT county FROM main."${A}"` }),
      ],
    );
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
    expect(chartChanges.get("qualified")?.pageFilters).toEqual({ except: ["county"] });
    expect(changes).toContainEqual({ blockId: "qualified", kind: "filter_turned_off", detail: expect.any(String) });
  });

  it("reports when an alias may reach an unreadable fallback chart", () => {
    const { chartChanges, changes } = _convert(
      [_filter({ columnName: "place", defaultValue: "Kern" })],
      [
        _chart({ id: "follows", sql: `SELECT county AS place FROM "${A}"` }),
        _chart({ id: "unreadable", sql: `UNPARSABLE FROM "${A}"` }),
      ],
    );
    expect(chartChanges.get("unreadable")?.pageFilters).toBeUndefined();
    expect(changes).toContainEqual({ blockId: "unreadable", kind: "numbers_may_change", detail: expect.stringMatching(/result columns/i) });
  });

  it("reports an additional possible target when an unreadable fallback chart already follows a filter", () => {
    const { filters, chartChanges, changes } = convertFilters({
      filterBlocks: [_filter({ defaultValue: "Kern" })],
      charts: [
        _chart({ id: "unreadable", sql: `SELECT * EXCLUDE ("id") FROM "${A}"` }),
        _chart({ id: "renamed", sql: `SELECT other_county AS county FROM "${A}"` }),
      ],
      fields: { datasets: { [A]: ["county", "other_county", "id"] }, caseTypes: {} },
    });
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY, { datasetId: A, columnName: "other_county" }] }]);
    expect(chartChanges.get("unreadable")?.pageFilters).toBeUndefined();
    expect(changes).toContainEqual({
      blockId: "unreadable", kind: "numbers_may_change", detail: expect.stringMatching(/may also filter.*other_county/i),
    });
  });

  it("reports that a fallback chart may start following a renamed filter once a choice is made", () => {
    const { changes } = _convert(
      [_filter({ columnName: "place" })],
      [
        _chart({ id: "follows", sql: `SELECT county AS place FROM "${A}"` }),
        _chart({ id: "unreadable", sql: `UNPARSABLE FROM "${A}"` }),
      ],
    );
    expect(changes).toContainEqual({
      blockId: "unreadable", kind: "numbers_may_change", detail: expect.stringMatching(/result columns/i),
    });
  });

  it("does not turn off a filter for a fallback result column known to be a list", () => {
    const sql = `SELECT county FROM main."${A}"`;
    const { block } = _chart({ id: "list", sql });
    const { props } = _chartWithGlobalTarget({ kind: "columnName", columnName: "place" }, "county");
    const listChart = {
      block,
      props: {
        ...props,
        nlQuery: { ...props.nlQuery, rawSql: sql },
        columnBindings: {
          ...props.columnBindings,
          sqlKey: sql,
          columns: props.columnBindings.columns.map((column) => ({ ...column, isArray: true })),
        },
      },
    };
    const { chartChanges, changes } = _convert(
      [_filter({ columnName: "place" })],
      [_chart({ sql: `SELECT county AS place FROM "${A}"` }), listChart],
    );
    expect(chartChanges.get("list")?.pageFilters).toBeUndefined();
    expect(changes.filter(({ blockId }) => blockId === "list")).toEqual([]);
  });

  it("leaves an unreadable chart to the live result when the original and converted names match", () => {
    const { chartChanges, changes } = _convert(
      [_filter({ defaultValue: "Kern" })],
      [_chart(), _chart({ id: "unreadable", sql: `UNPARSABLE FROM "${A}"` })],
    );
    expect(chartChanges.get("unreadable")?.pageFilters).toBeUndefined();
    expect(changes.filter(({ blockId }) => blockId === "unreadable")).toEqual([
      { blockId: "unreadable", kind: "filter_text_pattern", detail: expect.stringMatching(/leading and trailing spaces/i) },
    ]);
  });

  it("keeps DuckDB's unnamed row-count predicate in the chart SQL", () => {
    const { chartChanges, changes } = _convert(
      [_filter({ label: "Count", columnName: "count_star()", defaultValue: "2" })],
      [_chart({ sql: `SELECT county, count(*) FROM "${A}" GROUP BY county` })],
    );
    expect(chartChanges.get("c")?.settings).toMatchObject({
      query: { sql: expect.stringContaining(`"count_star()" = '2'`) },
    });
    expect(changes).toContainEqual({ blockId: "c", filterRef: expect.any(Object), kind: "filter_kept_in_query", detail: expect.any(String) });
  });

  it("reports an active predicate when an unnamed computed column cannot be verified", () => {
    const { chartChanges, changes } = _convert(
      [_filter({ label: "Upper county", columnName: "upper(county)", defaultValue: "KERN" })],
      [_chart({ sql: `SELECT county, upper(county) FROM "${A}"` })],
    );
    expect(chartChanges.get("c")).toBeUndefined();
    expect(changes).toContainEqual({
      blockId: "c", kind: "numbers_may_change", detail: expect.stringMatching(/result columns/i),
    });
  });

  it("keeps a result-filtered CTE chart on the result after fixing a computed value", () => {
    const sql = `WITH "${A}" AS (SELECT * FROM "${A}") SELECT county, row_number() OVER () AS n, 'Observed' AS tag FROM "${A}"`;
    const { filters, chartChanges } = _convert(
      [_filter({ defaultValue: "Kern" })],
      [_chart({ sql, localFilters: [_own({ label: "Tag", columnName: "tag", defaultValue: "Observed" })] })],
    );
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
    const settings = chartChanges.get("c")?.settings as { query: { sql: string } };
    expect(settings.query.sql).toContain(`"tag" = 'Observed'`);
    expect(GadgetSql.canFilterSourceRows(settings.query.sql)).toBe(false);
    expect(chartChanges.get("c")?.pageFilters).toBeUndefined();
  });

  it("keeps computed defaults in the query and shows the chart question and each value", () => {
    const { chartChanges, changes, filters } = _convert(
      [
        _filter({ filterId: "month", label: "Month", columnName: "month", defaultValue: "2020-12" }),
        _filter({ filterId: "band", label: "Band", columnName: "band", mode: "select_multi", defaultValue: '["Low","High"]' }),
      ],
      [_chart({ name: "Cases by county", sql: `SELECT strftime("day", '%Y-%m') AS "month", 'Low' AS band FROM "${A}"` })],
    );
    expect(chartChanges.get("c")).toMatchObject({
      name: "Cases by county (Month: 2020-12, Band: Low, High)", hideName: undefined,
      settings: { query: { sql: expect.stringMatching(/"month" = '2020-12'.*"band" IN \('Low', 'High'\)/) } },
    });
    expect(filters).toEqual([]);
    expect(changes.filter(({ kind }) => kind === "filter_kept_in_query")).toHaveLength(2);
  });

  it("shows a computed own filter's label and choice when the chart has no question", () => {
    const { chartChanges } = _convert([], [
      _chart({ sql: `SELECT upper(county) AS label FROM "${A}"`, localFilters: [_own({ label: "Place", columnName: "label", defaultValue: "KERN" })] }),
    ]);
    expect(chartChanges.get("c")).toMatchObject({ name: "Place: KERN", hideName: undefined });
  });

  it("keeps an unlabeled bound local filter and names it after the result column", () => {
    const { block, props } = _chartWithGlobalTarget(
      { kind: "unresolved", columnName: "county", reason: "missing" },
      "County of residence",
    );
    const { chartChanges } = _convert([], [{
      block,
      props: { ...props, localFilters: [{
        id: "local-county", label: "", columnId: "county-id" as QueryColumn.Id,
        mode: "select_single", optionsRaw: "", defaultValue: "Kern",
      }] },
    }]);

    expect(chartChanges.get(block.id)?.ownFilters).toEqual([
      { id: "local-county", label: "County of residence", targets: [CASES_COUNTY],
        mode: "select_single", options: [], defaults: ["Kern"] },
    ]);
  });

  it("keeps an unlabeled computed local predicate and names it after the result column", () => {
    const { chartChanges, changes } = _convert([], [
      _chart({
        name: "Cases by county",
        sql: `SELECT upper(county) AS "County upper" FROM "${A}"`,
        localFilters: [_own({ label: "", columnName: "County upper", defaultValue: "KERN" })],
      }),
    ]);

    expect(chartChanges.get("c")).toMatchObject({
      name: "Cases by county (County upper: KERN)", hideName: undefined,
      settings: { query: { sql: expect.stringContaining(`"County upper" = 'KERN'`) } },
    });
    expect(changes).toContainEqual({
      blockId: "c", filterRef: { scope: "local", ownerId: "c", id: "own", index: 0 }, kind: "filter_kept_in_query", detail: expect.stringContaining("County upper: KERN"),
    });
  });

  it("ignores a page filter with an empty label even when it has a starting value", () => {
    const { filters, chartChanges, changes } = _convert([_filter({ label: "", defaultValue: "Kern" })]);

    expect(filters).toEqual([]);
    expect(chartChanges.size).toBe(0);
    expect(changes).toEqual([
      { blockId: "block-", kind: "filter_removed", detail: expect.stringContaining("never configured") },
    ]);
  });

  it("drops computed filters at All, missing fields and unconfigured blocks", () => {
    const { chartChanges, changes, filters } = _convert(
      [
        _filter({ columnName: "band" }),
        _filter({ filterId: "missing", columnName: "missing" }),
        _filter({ filterId: "" }),
      ],
      [_chart({ sql: `SELECT 'Low' AS band FROM "${A}"` })],
    );
    expect(filters).toEqual([]);
    expect(chartChanges.get("c")).toBeUndefined();
    expect(changes.filter(({ kind }) => kind === "filter_removed")).toHaveLength(3);
    expect(changes).toContainEqual({ blockId: "c", filterRef: { scope: "page", ownerId: "block-county", id: "county" }, kind: "filter_not_followed", detail: expect.any(String) });
  });

  it.each([
    [{ mode: "none", subscribedFilterIds: [] }, "none"],
    [_follow("other"), { except: ["county"] }],
  ] as const)("honors a chart's existing global subscription %j", (subscription, expected) => {
    const { chartChanges, changes } = _convert(
      [_filter({ defaultValue: "Kern" })],
      [_chart({ id: "follows" }), _chart({ id: "opted-out", subscription })],
    );
    expect(chartChanges.get("opted-out")?.pageFilters).toEqual(expected);
    expect(changes.filter(({ blockId }) => blockId === "opted-out")).toEqual([]);
  });

  it("defers a schema-qualified chart without saved columns to the live result", () => {
    const { chartChanges, changes } = _convert(
      [_filter()],
      [_chart(), _chart({ id: "by-month", sql: `SELECT month FROM main."${A}"` })],
    );
    expect(chartChanges.get("by-month")).toBeUndefined();
    expect(changes.filter(({ blockId }) => blockId === "by-month")).toEqual([]);
  });

  it("reports both when a following chart's share and numbers can change", () => {
    const { changes } = _convert([_filter()], [
      _chart({ sql: `SELECT county, sum(cases) / sum(sum(cases)) OVER () AS share FROM "${A}" GROUP BY 1` }),
    ]);
    expect(changes.map(({ kind }) => kind)).toEqual(expect.arrayContaining(["share_of_total", "numbers_may_change"]));
  });

  it("keeps a local filter's options and starting value when it takes precedence", () => {
    const { chartChanges, changes } = _convert(
      [_filter()],
      [_chart({ localFilters: [_own({ mode: "select_multi", optionsRaw: "Kern, Alpine", defaultValue: '["Kern"]' })] })],
    );
    expect(chartChanges.get("c")?.ownFilters).toEqual([
      { id: "own", label: "Local county", mode: "select_multi", options: ["Kern", "Alpine"], defaults: ["Kern"], targets: [CASES_COUNTY] },
    ]);
    expect(changes).toContainEqual({ blockId: "c", kind: "filter_own_wins", detail: expect.stringMatching(/(?=.*All)(?=.*Kern)/) });
  });

  it.each([["", true], ["Kern", false]] as const)("warns when local precedence at %j changes the starting numbers", (localDefault, warns) => {
    const { changes } = _convert([_filter({ defaultValue: "Kern" })], [_chart({ localFilters: [_own({ defaultValue: localDefault })] })]);
    expect(changes.some(({ kind }) => kind === "filter_own_wins")).toBe(true);
    expect(changes.some(({ kind }) => kind === "numbers_may_change")).toBe(warns);
  });

  it("assigns unique filter ids across the page and copied charts", () => {
    const { chartChanges, changes } = _convert(
      [_filter()],
      ["a", "b"].map((id) => _chart({ id, localFilters: [_own({ id: "county" })] })),
    );
    expect(chartChanges.get("a")?.ownFilters?.map(({ id }) => id)).toEqual(["county--2"]);
    expect(chartChanges.get("b")?.ownFilters?.map(({ id }) => id)).toEqual(["county--3"]);
    expect(changes.filter(({ kind }) => kind === "id_changed").map(({ blockId }) => blockId)).toEqual(["a", "b"]);
  });

  it("removes a filter with no chart even if the dataset has a matching field", () => {
    const { filters, changes } = _convert([_filter()], []);
    expect(filters).toEqual([]);
    expect(changes).toContainEqual({ blockId: "block-county", filterRef: { scope: "page", ownerId: "block-county", id: "county" }, kind: "filter_removed", detail: expect.any(String) });
  });

  it("fixes an active alias in the query when only its result can be filtered", () => {
    const sql = `SELECT county AS place FROM main."${A}"`;
    const { filters, chartChanges, changes } = _convert([_filter({ columnName: "place", defaultValue: "Kern" })], [_chart({ sql })]);
    expect(filters).toEqual([]);
    expect(chartChanges.get("c")?.settings).toMatchObject({ query: { sql: expect.stringContaining(`"place" = 'Kern'`) } });
    expect(changes).toContainEqual({ blockId: "c", filterRef: expect.any(Object), kind: "filter_kept_in_query", detail: expect.any(String) });
  });

  it("registers a duplicated page filter with the last settings and the first value", () => {
    const { filters, changes } = _convert(
      [
        _filter({ label: "Month", columnName: "month", defaultValue: "Kern" }),
        _filter({ label: "Area", mode: "select_multi", optionsRaw: "Kern, Alpine", defaultValue: '["Alpine"]' }),
      ],
    );
    expect(filters).toEqual([
      { id: "county", label: "Area", mode: "select_multi", options: ["Kern", "Alpine"], defaults: ["Kern"], targets: [CASES_COUNTY] },
    ]);
    expect(changes.filter(({ kind }) => kind === "filter_removed")).toHaveLength(1);
  });

  it.each([
    { a: "", b: "Kern", winner: "B", owns: "on-a", defaults: [], listed: [] },
    { a: "Kern", b: "Alpine", winner: "A", owns: "on-b", defaults: ["Alpine"], listed: ["on-both"] },
    { a: "Kern", b: "Kern", winner: "A", owns: "on-b", defaults: ["Kern"], listed: [] },
  ])("merges two filters with defaults $a and $b on one field", ({ a, b, winner, owns, defaults, listed }) => {
    const { filters, chartChanges, changes } = _convert(
      [_filter({ filterId: "a", label: "A", defaultValue: a }), _filter({ filterId: "b", label: "B", defaultValue: b, optionsRaw: "Kern, Alpine" })],
      [_chart({ id: "on-a", subscription: _follow("a") }), _chart({ id: "on-b", subscription: _follow("b") }), _chart({ id: "on-both" })],
    );
    expect(filters.map(({ label }) => label)).toEqual([winner]);
    expect(chartChanges.get(owns)?.ownFilters).toMatchObject([{ defaults, label: winner === "A" ? "B" : "A" }]);
    expect(chartChanges.get(owns)?.pageFilters).toBeUndefined();
    const merged = changes.filter(({ kind }) => kind === "filter_merged");
    expect(merged).toHaveLength(1);
    ["A", "B", a || "All", b || "All", owns].forEach((word) => expect(merged[0]?.detail).toContain(word));
    expect(changes.filter(({ kind }) => kind === "numbers_may_change").map(({ blockId }) => blockId)).toEqual(listed);
  });

  it("gives a migrated starting value precedence over a chart's existing own filter at All", () => {
    const { filters, chartChanges, changes } = _convert(
      [_filter({ filterId: "a", label: "A", defaultValue: "Alpine" }), _filter({ filterId: "b", label: "B", defaultValue: "Kern" })],
      [_chart({ id: "on-a", subscription: _follow("a") }), _chart({ id: "on-b", subscription: _follow("b"), localFilters: [_own()] })],
    );
    expect(filters).toMatchObject([{ id: "a" }]);
    expect(chartChanges.get("on-b")?.ownFilters).toMatchObject([{ id: "b", defaults: ["Kern"] }]);
    expect(changes).toContainEqual({ blockId: "on-b", filterRef: { scope: "local", ownerId: "on-b", id: "own", index: 0 }, filterTargets: expect.any(Array), kind: "filter_merged", detail: expect.stringContaining("Local county") });
  });

  it("reports a page filter copy only when the chart retains it as its own", () => {
    const { chartChanges, changes } = _convert(
      [
        _filter({ filterId: "a", label: "A", defaultValue: "Alpine" }),
        _filter({ filterId: "b", label: "B", defaultValue: "Kern" }),
      ],
      [
        _chart({ id: "on-a", subscription: _follow("a") }),
        _chart({
          id: "on-b",
          subscription: _follow("b"),
          localFilters: [_own({ defaultValue: "Mono" })],
        }),
        _chart({ id: "on-b-only", subscription: _follow("b") }),
      ],
    );
    expect(chartChanges.get("on-b")?.ownFilters).toMatchObject([{ id: "own", defaults: ["Mono"] }]);
    expect(changes.filter(({ kind, blockId }) => kind === "filter_merged" && blockId === undefined)).toEqual([
      { kind: "filter_merged", filterRef: { scope: "page", ownerId: "block-B", id: "b" }, filterTargets: expect.any(Array), detail: expect.stringMatching(/own filter: on-b-only\.$/) },
    ]);
  });

  it("keeps the other targets of a filter that loses a shared field", () => {
    const { filters } = _convert(
      [_filter({ filterId: "a", label: "A" }), _filter({ filterId: "b", label: "B", defaultValue: "Kern" })],
      [_chart(), _chart({ id: "beds", sql: `SELECT "County" FROM "${B}"`, subscription: _follow("a") })],
    );
    expect(filters).toMatchObject([
      { id: "a", targets: [{ datasetId: B, columnName: "County" }] },
      { id: "b", targets: [CASES_COUNTY] },
    ]);
  });

  it("reports when a text predicate loses leading and trailing spaces", () => {
    const { changes } = _convert([_filter({ mode: "contains", defaultValue: " Kern " })]);
    expect(changes).toContainEqual({
      kind: "filter_text_pattern", detail: expect.stringMatching(/(?=.* Kern )(?=.*spaces)/),
    });
  });

  it("reports wildcard defaults that become literal text", () => {
    const { changes } = _convert([_filter({ mode: "contains", defaultValue: "a_%" })]);
    expect(changes).toContainEqual({ kind: "filter_text_pattern", detail: expect.stringContaining("a_%") });
  });
});
