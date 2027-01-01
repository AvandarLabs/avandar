/** Filter values, scope, and conflicts when a dashboard becomes a data page. */
import { describe, expect, it } from "vitest";
import { makeSqlExpressionKeyFromColumnExpression } from "$/models/queries/QueryResultColumnBindings/makeSqlExpressionKeyFromColumnExpression";
import { convertFilters } from "../convertFilters";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { GenericBlock } from "../../upgradeStoredConfig/upgradeStoredConfig";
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
  const { props } = _chartWithGlobalTarget({ target, columnName: "place" });
  const { block } = _chart({ id: "stale-chart", sql: currentSql });
  const key = makeSqlExpressionKeyFromColumnExpression({
    table: A,
    column: oldColumn,
  });
  return {
    block,
    props: {
      ...props,
      nlQuery: { ...props.nlQuery, rawSql: currentSql },
      columnBindings: {
        ...props.columnBindings,
        sqlKey: `SELECT ${oldColumn} AS "place" FROM "${A}"`,
        columns: props.columnBindings.columns.map((column) => {
          return {
            ...column,
            ...(hasExpression
              ? { expressionKey: key, sqlExpressionKey: key }
              : {}),
          };
        }),
      },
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
  it("turns off a page filter for a chart that did not return the column", () => {
    const { filters, chartChanges, changes } = _convert({
      filterBlocks: [_filter({ defaultValue: "Kern" })],
      charts: [
        _chart({ id: "by-county" }),
        _chart({ id: "by-month", sql: `SELECT "month" FROM "${A}"` }),
      ],
    });
    expect(filters).toMatchObject([
      { id: "county", targets: [CASES_COUNTY], defaults: ["Kern"] },
    ]);
    expect(chartChanges.get("by-county")?.pageFilters).toBeUndefined();
    expect(chartChanges.get("by-month")?.pageFilters).toEqual({
      except: ["county"],
    });
    expect(changes).toContainEqual({
      blockId: "by-month",
      kind: "filter_turned_off",
      detail: expect.any(String),
    });
    expect(
      changes.filter(({ kind }) => {
        return kind === "filter_moved";
      }),
    ).toHaveLength(1);
  });

  it("targets the original field when the chart renames it", () => {
    const { filters } = _convert({
      filterBlocks: [_filter({ columnName: "Place" })],
      charts: [
        _chart({
          sql: `SELECT "county" AS "Place", count(*) FROM "${A}" GROUP BY 1`,
        }),
      ],
    });
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
  });

  it("reports a lost page predicate when its other target gives a local filter precedence", () => {
    const { changes } = _convert({
      filterBlocks: [_filter({ columnName: "place", defaultValue: "Kern" })],
      charts: [
        _chart({
          id: "by-county",
          sql: `SELECT county AS place, month FROM "${A}"`,
          localFilters: [
            _own({
              label: "Local month",
              columnName: "month",
              defaultValue: "Kern",
            }),
          ],
        }),
        _chart({ id: "by-month", sql: `SELECT month AS place FROM "${A}"` }),
      ],
    });
    expect(changes).toContainEqual({
      blockId: "by-county",
      kind: "numbers_may_change",
      detail: expect.stringContaining("County"),
    });
  });

  it("follows a persisted global target ID after its result column is renamed", () => {
    const { filters, chartChanges } = _convert({
      filterBlocks: [_filter({ columnName: "County", defaultValue: "Kern" })],
      charts: [
        _chartWithGlobalTarget({
          target: {
            kind: "columnId",
            columnId: "county-id" as QueryColumn.Id,
            authoringColumnName: "County",
          },
          columnName: "place",
        }),
      ],
    });
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
    expect(chartChanges.get("bound-chart")).toBeUndefined();
  });

  it("honors a persisted unresolved target while its authored column is unchanged", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [_filter({ defaultValue: "Kern" })],
      charts: [
        _chart(),
        _chartWithGlobalTarget({
          target: {
            kind: "unresolved",
            columnName: "county",
            reason: "missing",
          },
          columnName: "county",
        }),
      ],
    });
    expect(chartChanges.get("bound-chart")?.pageFilters).toEqual({
      except: ["county"],
    });
    expect(changes).toContainEqual({
      blockId: "bound-chart",
      kind: "filter_turned_off",
      detail: expect.any(String),
    });
  });

  it("retries an unresolved authored name after the saved query changes", () => {
    const input = _chartWithStaleTarget({
      target: { kind: "unresolved", columnName: "County", reason: "missing" },
      oldColumn: "month",
      currentSql: `SELECT county FROM "${A}"`,
    });
    const { filters } = _convert({
      filterBlocks: [_filter({ columnName: "County", defaultValue: "Kern" })],
      charts: [input],
    });
    expect(filters).toMatchObject([
      { targets: [CASES_COUNTY], defaults: ["Kern"] },
    ]);
  });

  it("follows a stale saved column ID across a verified expression's rename", () => {
    const input = _chartWithStaleTarget({
      target: {
        kind: "columnId",
        columnId: "county-id" as QueryColumn.Id,
        authoringColumnName: "County",
      },
      currentSql: `SELECT county AS region FROM "${A}"`,
    });
    const { filters, changes } = _convert({
      filterBlocks: [_filter({ columnName: "County", defaultValue: "Kern" })],
      charts: [input],
    });
    expect(filters).toMatchObject([
      { targets: [CASES_COUNTY], defaults: ["Kern"] },
    ]);
    expect(
      changes.some(({ blockId, kind }) => {
        return blockId === input.block.id && kind === "numbers_may_change";
      }),
    ).toBe(false);
  });

  it("turns off a stale ID when the old alias now selects a different expression", () => {
    const input = _chartWithStaleTarget({
      target: {
        kind: "columnId",
        columnId: "county-id" as QueryColumn.Id,
        authoringColumnName: "County",
      },
      currentSql: `SELECT month AS place FROM "${A}"`,
    });
    const { filters, chartChanges, changes } = _convert({
      filterBlocks: [_filter({ columnName: "County", defaultValue: "Kern" })],
      charts: [_chart(), input],
    });
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
    expect(chartChanges.get(input.block.id)?.pageFilters).toEqual({
      except: ["county"],
    });
    expect(changes).toContainEqual({
      blockId: input.block.id,
      kind: "filter_turned_off",
      detail: expect.any(String),
    });
  });

  it("reports a stale saved ID without expression evidence even when its old alias exists", () => {
    const input = _chartWithStaleTarget({
      target: {
        kind: "columnId",
        columnId: "county-id" as QueryColumn.Id,
        authoringColumnName: "County",
      },
      currentSql: `SELECT month AS place FROM "${A}"`,
      hasExpression: false,
    });
    const { filters, changes } = _convert({
      filterBlocks: [_filter({ columnName: "County", defaultValue: "Kern" })],
      charts: [input],
    });
    expect(filters).toEqual([]);
    expect(changes).toContainEqual({
      blockId: input.block.id,
      kind: "numbers_may_change",
      detail: expect.stringMatching(/result columns/i),
    });
  });

  it("binds the new authored column after a filter name changes", () => {
    const { filters } = _convert({
      filterBlocks: [_filter({ columnName: "place" })],
      charts: [
        _chartWithGlobalTarget({
          target: {
            kind: "unresolved",
            columnName: "county",
            reason: "missing",
          },
          columnName: "place",
        }),
      ],
    });
    expect(filters).toMatchObject([{ targets: [CASES_COUNTY] }]);
  });
});
