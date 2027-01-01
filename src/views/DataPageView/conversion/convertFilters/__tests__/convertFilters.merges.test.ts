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
  it("keeps a local filter's options and starting value when it takes precedence", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [_filter()],
      charts: [
        _chart({
          localFilters: [
            _own({
              mode: "select_multi",
              optionsRaw: "Kern, Alpine",
              defaultValue: '["Kern"]',
            }),
          ],
        }),
      ],
    });
    expect(chartChanges.get("c")?.ownFilters).toEqual([
      {
        id: "own",
        label: "Local county",
        mode: "select_multi",
        options: ["Kern", "Alpine"],
        defaults: ["Kern"],
        targets: [CASES_COUNTY],
      },
    ]);
    expect(changes).toContainEqual({
      blockId: "c",
      kind: "filter_own_wins",
      detail: expect.stringMatching(/(?=.*All)(?=.*Kern)/),
    });
  });

  it.each([
    ["", true],
    ["Kern", false],
  ] as const)(
    "warns when local precedence at %j changes the starting numbers",
    (localDefault, warns) => {
      const { changes } = _convert({
        filterBlocks: [_filter({ defaultValue: "Kern" })],
        charts: [
          _chart({ localFilters: [_own({ defaultValue: localDefault })] }),
        ],
      });
      expect(
        changes.some(({ kind }) => {
          return kind === "filter_own_wins";
        }),
      ).toBe(true);
      expect(
        changes.some(({ kind }) => {
          return kind === "numbers_may_change";
        }),
      ).toBe(warns);
    },
  );

  it("assigns unique filter ids across the page and copied charts", () => {
    const { chartChanges, changes } = _convert({
      filterBlocks: [_filter()],
      charts: ["a", "b"].map((id) => {
        return _chart({ id, localFilters: [_own({ id: "county" })] });
      }),
    });
    expect(
      chartChanges.get("a")?.ownFilters?.map(({ id }) => {
        return id;
      }),
    ).toEqual(["county--2"]);
    expect(
      chartChanges.get("b")?.ownFilters?.map(({ id }) => {
        return id;
      }),
    ).toEqual(["county--3"]);
    expect(
      changes
        .filter(({ kind }) => {
          return kind === "id_changed";
        })
        .map(({ blockId }) => {
          return blockId;
        }),
    ).toEqual(["a", "b"]);
  });

  it("removes a filter with no chart even if the dataset has a matching field", () => {
    const { filters, changes } = _convert({
      filterBlocks: [_filter()],
      charts: [],
    });
    expect(filters).toEqual([]);
    expect(changes).toContainEqual({
      blockId: "block-county",
      filterRef: { scope: "page", ownerId: "block-county", id: "county" },
      kind: "filter_removed",
      detail: expect.any(String),
    });
  });

  it("fixes an active alias in the query when only its result can be filtered", () => {
    const sql = `SELECT county AS place FROM main."${A}"`;
    const { filters, chartChanges, changes } = _convert({
      filterBlocks: [_filter({ columnName: "place", defaultValue: "Kern" })],
      charts: [_chart({ sql })],
    });
    expect(filters).toEqual([]);
    expect(chartChanges.get("c")?.settings).toMatchObject({
      query: { sql: expect.stringContaining(`"place" = 'Kern'`) },
    });
    expect(changes).toContainEqual({
      blockId: "c",
      filterRef: expect.any(Object),
      kind: "filter_kept_in_query",
      detail: expect.any(String),
    });
  });

  it("registers a duplicated page filter with the last settings and the first value", () => {
    const { filters, changes } = _convert({
      filterBlocks: [
        _filter({ label: "Month", columnName: "month", defaultValue: "Kern" }),
        _filter({
          label: "Area",
          mode: "select_multi",
          optionsRaw: "Kern, Alpine",
          defaultValue: '["Alpine"]',
        }),
      ],
    });
    expect(filters).toEqual([
      {
        id: "county",
        label: "Area",
        mode: "select_multi",
        options: ["Kern", "Alpine"],
        defaults: ["Kern"],
        targets: [CASES_COUNTY],
      },
    ]);
    expect(
      changes.filter(({ kind }) => {
        return kind === "filter_removed";
      }),
    ).toHaveLength(1);
  });

  it.each([
    { a: "", b: "Kern", winner: "B", owns: "on-a", defaults: [], listed: [] },
    {
      a: "Kern",
      b: "Alpine",
      winner: "A",
      owns: "on-b",
      defaults: ["Alpine"],
      listed: ["on-both"],
    },
    {
      a: "Kern",
      b: "Kern",
      winner: "A",
      owns: "on-b",
      defaults: ["Kern"],
      listed: [],
    },
  ])(
    "merges two filters with defaults $a and $b on one field",
    ({ a, b, winner, owns, defaults, listed }) => {
      const { filters, chartChanges, changes } = _convert({
        filterBlocks: [
          _filter({ filterId: "a", label: "A", defaultValue: a }),
          _filter({
            filterId: "b",
            label: "B",
            defaultValue: b,
            optionsRaw: "Kern, Alpine",
          }),
        ],
        charts: [
          _chart({ id: "on-a", subscription: _follow("a") }),
          _chart({ id: "on-b", subscription: _follow("b") }),
          _chart({ id: "on-both" }),
        ],
      });
      expect(
        filters.map(({ label }) => {
          return label;
        }),
      ).toEqual([winner]);
      expect(chartChanges.get(owns)?.ownFilters).toMatchObject([
        { defaults, label: winner === "A" ? "B" : "A" },
      ]);
      expect(chartChanges.get(owns)?.pageFilters).toBeUndefined();
      const merged = changes.filter(({ kind }) => {
        return kind === "filter_merged";
      });
      expect(merged).toHaveLength(1);
      ["A", "B", a || "All", b || "All", owns].forEach((word) => {
        return expect(merged[0]?.detail).toContain(word);
      });
      expect(
        changes
          .filter(({ kind }) => {
            return kind === "numbers_may_change";
          })
          .map(({ blockId }) => {
            return blockId;
          }),
      ).toEqual(listed);
    },
  );
});
