/** Filter values, scope, and conflicts when a dashboard becomes a data page. */
import { describe, expect, it } from "vitest";
import { convertFilters } from "../convertFilters";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GenericBlock } from "../../upgradeStoredConfig/upgradeStoredConfig";
import type {
  GlobalFilterSubscription,
  LegacyLocalFilter,
} from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { Props as FilterProps } from "@/views/DataPagesApp/AvaPage/pblocks/FilterPBlock/FilterPBlock";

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
  it("gives a migrated starting value precedence over a chart's existing own filter at All", () => {
    const { filters, chartChanges, changes } = _convert({
      filterBlocks: [
        _filter({ filterId: "a", label: "A", defaultValue: "Alpine" }),
        _filter({ filterId: "b", label: "B", defaultValue: "Kern" }),
      ],
      charts: [
        _chart({ id: "on-a", subscription: _follow("a") }),
        _chart({
          id: "on-b",
          subscription: _follow("b"),
          localFilters: [_own()],
        }),
      ],
    });
    expect(filters).toMatchObject([{ id: "a" }]);
    expect(chartChanges.get("on-b")?.ownFilters).toMatchObject([
      { id: "b", defaults: ["Kern"] },
    ]);
    expect(changes).toContainEqual({
      blockId: "on-b",
      filterRef: { scope: "local", ownerId: "on-b", id: "own", index: 0 },
      filterTargets: expect.any(Array),
      kind: "filter_merged",
      detail: expect.stringContaining("Local county"),
    });
  });

  it("reports a page filter copy only when the chart retains it as its own", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [
        _filter({ filterId: "a", label: "A", defaultValue: "Alpine" }),
        _filter({ filterId: "b", label: "B", defaultValue: "Kern" }),
      ],
      charts: [
        _chart({ id: "on-a", subscription: _follow("a") }),
        _chart({
          id: "on-b",
          subscription: _follow("b"),
          localFilters: [_own({ defaultValue: "Mono" })],
        }),
        _chart({ id: "on-b-only", subscription: _follow("b") }),
      ],
    });
    expect(chartChanges.get("on-b")?.ownFilters).toMatchObject([
      { id: "own", defaults: ["Mono"] },
    ]);
    expect(
      changes.filter(({ kind, blockId }) => {
        return kind === "filter_merged" && blockId === undefined;
      }),
    ).toEqual([
      {
        kind: "filter_merged",
        filterRef: { scope: "page", ownerId: "block-B", id: "b" },
        filterTargets: expect.any(Array),
        detail: expect.stringMatching(/own filter: on-b-only\.$/),
      },
    ]);
  });

  it("keeps the other targets of a filter that loses a shared field", () => {
    const { filters } = _convert({
      filterBlocks: [
        _filter({ filterId: "a", label: "A" }),
        _filter({ filterId: "b", label: "B", defaultValue: "Kern" }),
      ],
      charts: [
        _chart(),
        _chart({
          id: "beds",
          sql: `SELECT "County" FROM "${B}"`,
          subscription: _follow("a"),
        }),
      ],
    });
    expect(filters).toMatchObject([
      { id: "a", targets: [{ datasetId: B, columnName: "County" }] },
      { id: "b", targets: [CASES_COUNTY] },
    ]);
  });

  it.for([
    {
      mode: "select_single",
      defaultValue: " Kern",
      expected: /leading and trailing spaces/,
    },
    { mode: "select_multi", defaultValue: '[""]', expected: /blank starting/ },
    {
      mode: "select_multi",
      defaultValue: '["","Kern"]',
      expected: /blank starting/,
    },
    { mode: "select_single", defaultValue: "   ", expected: undefined },
  ] as const)(
    "reports known changes to select defaults for $defaultValue",
    ({ mode, defaultValue, expected }) => {
      const page = _convert({
        filterBlocks: [_filter({ mode, defaultValue })],
      });
      const own = _convert({
        filterBlocks: [],
        charts: [_chart({ localFilters: [_own({ mode, defaultValue })] })],
      });
      [page, own].forEach(({ changes }) => {
        const notices = changes.filter(({ kind }) => {
          return kind === "filter_text_pattern";
        });
        expect(notices).toEqual(
          expected
            ? [
                {
                  blockId: "c",
                  kind: "filter_text_pattern",
                  detail: expect.stringMatching(expected),
                },
              ]
            : [],
        );
      });
    },
  );

  it("reports when a text predicate loses leading and trailing spaces", () => {
    const { changes } = _convert({
      filterBlocks: [_filter({ mode: "contains", defaultValue: " Kern " })],
    });
    expect(changes).toContainEqual({
      kind: "filter_text_pattern",
      detail: expect.stringMatching(/(?=.* Kern )(?=.*spaces)/),
    });
  });

  it("reports wildcard defaults that become literal text", () => {
    const { changes } = _convert({
      filterBlocks: [_filter({ mode: "contains", defaultValue: "a_%" })],
    });
    expect(changes).toContainEqual({
      kind: "filter_text_pattern",
      detail: expect.stringContaining("a_%"),
    });
  });
});
