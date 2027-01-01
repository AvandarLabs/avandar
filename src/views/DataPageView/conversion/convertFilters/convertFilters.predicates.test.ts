/** Filter values, scope, and conflicts when a dashboard becomes a data page. */
import { describe, expect, it } from "vitest";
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

function _follow(...subscribedFilterIds: string[]): GlobalFilterSubscription {
  return { mode: "selected", subscribedFilterIds };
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
  it("keeps computed defaults in the query and shows the chart question and each value", () => {
    const { chartChanges, changes, filters } = _convert({
      filterBlocks: [
        _filter({
          filterId: "month",
          label: "Month",
          columnName: "month",
          defaultValue: "2020-12",
        }),
        _filter({
          filterId: "band",
          label: "Band",
          columnName: "band",
          mode: "select_multi",
          defaultValue: '["Low","High"]',
        }),
      ],
      charts: [
        _chart({
          name: "Cases by county",
          sql: `SELECT strftime("day", '%Y-%m') AS "month", 'Low' AS band FROM "${A}"`,
        }),
      ],
    });
    expect(chartChanges.get("c")).toMatchObject({
      name: "Cases by county (Month: 2020-12, Band: Low, High)",
      hideName: undefined,
      settings: {
        query: {
          sql: expect.stringMatching(
            /"month" = '2020-12'.*"band" IN \('Low', 'High'\)/,
          ),
        },
      },
    });
    expect(filters).toEqual([]);
    expect(
      changes.filter(({ kind }) => {
        return kind === "filter_kept_in_query";
      }),
    ).toHaveLength(2);
  });

  it("shows a computed own filter's label and choice when the chart has no question", () => {
    const { chartChanges } = _convert({
      filterBlocks: [],
      charts: [
        _chart({
          sql: `SELECT upper(county) AS label FROM "${A}"`,
          localFilters: [
            _own({ label: "Place", columnName: "label", defaultValue: "KERN" }),
          ],
        }),
      ],
    });
    expect(chartChanges.get("c")).toMatchObject({
      name: "Place: KERN",
      hideName: undefined,
    });
  });

  it("keeps an unlabeled bound local filter and names it after the result column", () => {
    const { block, props } = _chartWithGlobalTarget({
      target: { kind: "unresolved", columnName: "county", reason: "missing" },
      columnName: "County of residence",
    });
    const { chartChanges } = _convert({
      filterBlocks: [],
      charts: [
        {
          block,
          props: {
            ...props,
            localFilters: [
              {
                id: "local-county",
                label: "",
                columnId: "county-id" as QueryColumn.Id,
                mode: "select_single",
                optionsRaw: "",
                defaultValue: "Kern",
              },
            ],
          },
        },
      ],
    });

    expect(chartChanges.get(block.id)?.ownFilters).toEqual([
      {
        id: "local-county",
        label: "County of residence",
        targets: [CASES_COUNTY],
        mode: "select_single",
        options: [],
        defaults: ["Kern"],
      },
    ]);
  });

  it("keeps an unlabeled computed local predicate and names it after the result column", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [],
      charts: [
        _chart({
          name: "Cases by county",
          sql: `SELECT upper(county) AS "County upper" FROM "${A}"`,
          localFilters: [
            _own({
              label: "",
              columnName: "County upper",
              defaultValue: "KERN",
            }),
          ],
        }),
      ],
    });

    expect(chartChanges.get("c")).toMatchObject({
      name: "Cases by county (County upper: KERN)",
      hideName: undefined,
      settings: {
        query: { sql: expect.stringContaining(`"County upper" = 'KERN'`) },
      },
    });
    expect(changes).toContainEqual({
      blockId: "c",
      filterRef: { scope: "local", ownerId: "c", id: "own", index: 0 },
      kind: "filter_kept_in_query",
      detail: expect.stringContaining("County upper: KERN"),
    });
  });

  it("ignores a page filter with an empty label even when it has a starting value", () => {
    const { filters, chartChanges, changes } = _convert({
      filterBlocks: [_filter({ label: "", defaultValue: "Kern" })],
    });

    expect(filters).toEqual([]);
    expect(chartChanges.size).toBe(0);
    expect(changes).toEqual([
      {
        blockId: "block-",
        kind: "filter_removed",
        detail: expect.stringContaining("never configured"),
      },
    ]);
  });

  it("drops computed filters at All, missing fields and unconfigured blocks", () => {
    const { chartChanges, changes, filters } = _convert({
      filterBlocks: [
        _filter({ columnName: "band" }),
        _filter({ filterId: "missing", columnName: "missing" }),
        _filter({ filterId: "" }),
      ],
      charts: [_chart({ sql: `SELECT 'Low' AS band FROM "${A}"` })],
    });
    expect(filters).toEqual([]);
    expect(chartChanges.get("c")).toBeUndefined();
    expect(
      changes.filter(({ kind }) => {
        return kind === "filter_removed";
      }),
    ).toHaveLength(3);
    expect(changes).toContainEqual({
      blockId: "c",
      filterRef: { scope: "page", ownerId: "block-county", id: "county" },
      kind: "filter_not_followed",
      detail: expect.any(String),
    });
  });

  it.each([
    [{ mode: "none", subscribedFilterIds: [] }, "none"],
    [_follow("other"), { except: ["county"] }],
  ] as const)(
    "honors a chart's existing global subscription %j",
    (subscription, expected) => {
      const { chartChanges, changes } = _convert({
        filterBlocks: [_filter({ defaultValue: "Kern" })],
        charts: [
          _chart({ id: "follows" }),
          _chart({ id: "opted-out", subscription }),
        ],
      });
      expect(chartChanges.get("opted-out")?.pageFilters).toEqual(expected);
      expect(
        changes.filter(({ blockId }) => {
          return blockId === "opted-out";
        }),
      ).toEqual([]);
    },
  );

  it("defers a schema-qualified chart without saved columns to the live result", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [_filter()],
      charts: [
        _chart(),
        _chart({ id: "by-month", sql: `SELECT month FROM main."${A}"` }),
      ],
    });
    expect(chartChanges.get("by-month")).toBeUndefined();
    expect(
      changes.filter(({ blockId }) => {
        return blockId === "by-month";
      }),
    ).toEqual([]);
  });

  it("reports both when a following chart's share and numbers can change", () => {
    const { changes } = _convert({
      filterBlocks: [_filter()],
      charts: [
        _chart({
          sql: `SELECT county, sum(cases) / sum(sum(cases)) OVER () AS share FROM "${A}" GROUP BY 1`,
        }),
      ],
    });
    expect(
      changes.map(({ kind }) => {
        return kind;
      }),
    ).toEqual(expect.arrayContaining(["share_of_total", "numbers_may_change"]));
  });
});
