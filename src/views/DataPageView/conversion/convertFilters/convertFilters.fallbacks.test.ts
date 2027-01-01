/** Filter values, scope, and conflicts when a dashboard becomes a data page. */
import { describe, expect, it } from "vitest";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { convertFilters } from "./convertFilters";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";
import type {
  GlobalFilterSubscription,
  LegacyLocalFilter,
} from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { Props as FilterProps } from "@/views/DataPagesApp/AvaPage/pblocks/FilterPBlock/FilterPBlock";
import type { DataPageFilterTarget } from "@/views/DataPagesApp/DataPageFilterStateManager/makeColumnBindingsFromDataPageFilters/makeColumnBindingsFromDataPageFilters";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const FIELDS = {
  datasets: { [A]: ["county", "day", "month", "cases"], [B]: ["County"] },
  caseTypes: {},
};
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

type ChartOptions = {
  id?: string;
  sql?: string;
  name?: string;
  localFilters?: readonly LegacyLocalFilter[];
  subscription?: GlobalFilterSubscription;
};

function _chart({
  id = "c",
  sql = SQL,
  name,
  localFilters = [],
  subscription = { mode: "all", subscribedFilterIds: [] },
}: ChartOptions = {}): {
  block: DataPageDocument.GadgetBlock;
  props: Extract<DataVizPBlockProps, { columnBindingVersion: 0 }>;
} {
  return {
    block: {
      type: "gadget",
      kind: "chart",
      id,
      height: 420,
      ...(name ? { name } : {}),
      hideName: true,
      settings: {
        query: { sql, ...(name ? { question: name } : {}) },
        columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
      },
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

function _chartWithGlobalTarget({
  target,
  columnName,
  id = "bound-chart",
}: Readonly<{
  target: DataPageFilterTarget;
  columnName: string;
  id?: string;
}>) {
  const sql = `SELECT county AS "${columnName}" FROM "${A}"`;
  const { block, props } = _chart({ id, sql });
  return {
    block,
    props: {
      ...props,
      columnBindingVersion: 1 as const,
      vizConfig: { vizType: "table" as const },
      columnBindings: {
        version: 1 as const,
        scopeKey: id,
        sqlKey: sql,
        columns: [
          {
            id: "county-id" as QueryColumn.Id,
            name: columnName,
            dataType: "varchar" as const,
          },
        ],
      },
      globalFilterTargets: { county: target },
      localFilters: [],
    },
  };
}

function _convert({
  filterBlocks,
  charts = [_chart()],
}: Readonly<{
  filterBlocks: GenericBlock[];
  charts?: Parameters<typeof convertFilters>[0]["charts"];
}>) {
  return convertFilters({ filterBlocks, charts, fields: FIELDS });
}

describe("convertFilters", () => {
  it("turns off a converted alias on a fallback chart whose known result never had that alias", () => {
    const { filters, chartChanges, changes } = _convert({
      filterBlocks: [_filter({ columnName: "place", defaultValue: "Kern" })],
      charts: [
        _chart({ id: "follows", sql: `SELECT county AS place FROM "${A}"` }),
        _chart({ id: "qualified", sql: `SELECT county FROM main."${A}"` }),
      ],
    });
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
    expect(chartChanges.get("qualified")?.pageFilters).toEqual({
      except: ["county"],
    });
    expect(changes).toContainEqual({
      blockId: "qualified",
      kind: "filter_turned_off",
      detail: expect.any(String),
    });
  });

  it("reports when an alias may reach an unreadable fallback chart", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [_filter({ columnName: "place", defaultValue: "Kern" })],
      charts: [
        _chart({ id: "follows", sql: `SELECT county AS place FROM "${A}"` }),
        _chart({ id: "unreadable", sql: `UNPARSABLE FROM "${A}"` }),
      ],
    });
    expect(chartChanges.get("unreadable")?.pageFilters).toBeUndefined();
    expect(changes).toContainEqual({
      blockId: "unreadable",
      kind: "numbers_may_change",
      detail: expect.stringMatching(/result columns/i),
    });
  });

  it("reports an additional possible target when an unreadable fallback chart already follows a filter", () => {
    const { filters, chartChanges, changes } = convertFilters({
      filterBlocks: [_filter({ defaultValue: "Kern" })],
      charts: [
        _chart({
          id: "unreadable",
          sql: `SELECT * EXCLUDE ("id") FROM "${A}"`,
        }),
        _chart({
          id: "renamed",
          sql: `SELECT other_county AS county FROM "${A}"`,
        }),
      ],
      fields: {
        datasets: { [A]: ["county", "other_county", "id"] },
        caseTypes: {},
      },
    });
    expect(filters).toMatchObject([
      { targets: [CASES_COUNTY, { datasetId: A, columnName: "other_county" }] },
    ]);
    expect(chartChanges.get("unreadable")?.pageFilters).toBeUndefined();
    expect(changes).toContainEqual({
      blockId: "unreadable",
      kind: "numbers_may_change",
      detail: expect.stringMatching(/may also filter.*other_county/i),
    });
  });

  it("reports that a fallback chart may start following a renamed filter once a choice is made", () => {
    const { changes } = _convert({
      filterBlocks: [_filter({ columnName: "place" })],
      charts: [
        _chart({ id: "follows", sql: `SELECT county AS place FROM "${A}"` }),
        _chart({ id: "unreadable", sql: `UNPARSABLE FROM "${A}"` }),
      ],
    });
    expect(changes).toContainEqual({
      blockId: "unreadable",
      kind: "numbers_may_change",
      detail: expect.stringMatching(/result columns/i),
    });
  });

  it("does not turn off a filter for a fallback result column known to be a list", () => {
    const sql = `SELECT county FROM main."${A}"`;
    const { block } = _chart({ id: "list", sql });
    const { props } = _chartWithGlobalTarget({
      target: { kind: "columnName", columnName: "place" },
      columnName: "county",
    });
    const listChart = {
      block,
      props: {
        ...props,
        nlQuery: { ...props.nlQuery, rawSql: sql },
        columnBindings: {
          ...props.columnBindings,
          sqlKey: sql,
          columns: props.columnBindings.columns.map((column) => {
            return {
              ...column,
              isArray: true,
            };
          }),
        },
      },
    };
    const { chartChanges, changes } = _convert({
      filterBlocks: [_filter({ columnName: "place" })],
      charts: [
        _chart({ sql: `SELECT county AS place FROM "${A}"` }),
        listChart,
      ],
    });
    expect(chartChanges.get("list")?.pageFilters).toBeUndefined();
    expect(
      changes.filter(({ blockId }) => {
        return blockId === "list";
      }),
    ).toEqual([]);
  });

  it("leaves an unreadable chart to the live result when the original and converted names match", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [_filter({ defaultValue: "Kern" })],
      charts: [
        _chart(),
        _chart({ id: "unreadable", sql: `UNPARSABLE FROM "${A}"` }),
      ],
    });
    expect(chartChanges.get("unreadable")?.pageFilters).toBeUndefined();
    expect(
      changes.filter(({ blockId }) => {
        return blockId === "unreadable";
      }),
    ).toEqual([
      {
        blockId: "unreadable",
        kind: "filter_text_pattern",
        detail: expect.stringMatching(/leading and trailing spaces/i),
      },
    ]);
  });

  it("keeps DuckDB's unnamed row-count predicate in the chart SQL", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [
        _filter({
          label: "Count",
          columnName: "count_star()",
          defaultValue: "2",
        }),
      ],
      charts: [
        _chart({ sql: `SELECT county, count(*) FROM "${A}" GROUP BY county` }),
      ],
    });
    expect(chartChanges.get("c")?.settings).toMatchObject({
      query: { sql: expect.stringContaining(`"count_star()" = '2'`) },
    });
    expect(changes).toContainEqual({
      blockId: "c",
      filterRef: expect.any(Object),
      kind: "filter_kept_in_query",
      detail: expect.any(String),
    });
  });

  it("reports an active predicate when an unnamed computed column cannot be verified", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [
        _filter({
          label: "Upper county",
          columnName: "upper(county)",
          defaultValue: "KERN",
        }),
      ],
      charts: [_chart({ sql: `SELECT county, upper(county) FROM "${A}"` })],
    });
    expect(chartChanges.get("c")).toBeUndefined();
    expect(changes).toContainEqual({
      blockId: "c",
      kind: "numbers_may_change",
      detail: expect.stringMatching(/result columns/i),
    });
  });

  it("keeps a result-filtered CTE chart on the result after fixing a computed value", () => {
    const sql = `WITH "${A}" AS (SELECT * FROM "${A}") SELECT county, row_number() OVER () AS n, 'Observed' AS tag FROM "${A}"`;
    const { filters, chartChanges } = _convert({
      filterBlocks: [_filter({ defaultValue: "Kern" })],
      charts: [
        _chart({
          sql,
          localFilters: [
            _own({ label: "Tag", columnName: "tag", defaultValue: "Observed" }),
          ],
        }),
      ],
    });
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
    const settings = chartChanges.get("c")?.settings as {
      query: { sql: string };
    };
    expect(settings.query.sql).toContain(`"tag" = 'Observed'`);
    expect(GadgetSql.canFilterSourceRows(settings.query.sql)).toBe(false);
    expect(chartChanges.get("c")?.pageFilters).toBeUndefined();
  });
});
