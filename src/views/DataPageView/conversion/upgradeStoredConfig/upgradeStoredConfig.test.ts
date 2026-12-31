import { assert, describe, expect, it } from "vitest";
import {
  makeCard,
  makeChart,
  makeColumns,
  makeConfig,
  makeList,
  makeOldPage,
  makeSection,
  SQL,
  V0_CHART,
  V2_LINE,
  V3_CHART,
} from "../fixtures/makeAvaPageConfigs";
import { upgradeStoredConfig } from "./upgradeStoredConfig";

function _deepFreeze(value: unknown): void {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(_deepFreeze);
    Object.freeze(value);
  }
}

describe("upgradeStoredConfig", () => {
  it("upgrades a chart inside columns like one outside them", () => {
    const inside = upgradeStoredConfig(
      makeConfig({
        version: 2,
        content: [makeColumns({ id: "cols", col1: [V2_LINE], col2: [] })],
      }),
    );
    const outside = upgradeStoredConfig(
      makeConfig({ version: 2, content: [V2_LINE] }),
    );

    assert(outside.status === "ready");
    assert(inside.status === "ready");
    expect(inside.version).toBe(2);
    expect(inside.page.content[0]?.props).toHaveProperty(
      "col1",
      outside.page.content,
    );
    expect(inside.changes).toEqual([
      {
        blockId: "nested",
        kind: "old_form_in_column",
        detail: expect.any(String),
      },
    ]);
  });

  it("upgrades an unversioned chart three levels deep", () => {
    const config = makeConfig({
      version: undefined,
      content: [
        makeSection({
          id: "s",
          content: [
            makeCard({
              id: "c",
              content: [makeColumns({ id: "cols", col1: [V0_CHART], col2: [] })],
            }),
          ],
        }),
      ],
    });

    const result = upgradeStoredConfig(config);

    assert(result.status === "ready");
    expect(result.page.content).toHaveProperty(
      "0.props.content.0.props.content.0.props.col1.0.props",
      expect.objectContaining({
        id: "nested",
        columnBindingVersion: 0,
        globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
      }),
    );
  });

  it("upgrades a detached chart from the page's original version", () => {
    const config = {
      ...makeConfig({ version: 2, content: [] }),
      zones: { "removed:content": [V2_LINE] },
    };

    const result = upgradeStoredConfig(config);

    assert(result.status === "ready");
    expect(result.page.zones).toMatchObject({
      "removed:content": [
        {
          type: "DataViz",
          props: {
            id: "nested",
            columnBindingVersion: 0,
            vizConfig: { series: [{ key: "cases" }] },
          },
        },
      ],
    });
  });

  it.each([null, "text", { root: {} }, makeConfig({ version: 99, content: [] })])(
    "says it cannot read %j",
    (config) => {
      expect(upgradeStoredConfig(config).status).toBe("unreadable");
    },
  );

  it("reports a newer schema version in the reason", () => {
    const result = upgradeStoredConfig(makeConfig({ version: 99, content: [] }));

    expect(result).toMatchObject({
      status: "unreadable",
      detail: expect.stringMatching(/version 99.*newer/i),
    });
  });

  it("uses the title from a legacy root with inline props", () => {
    const result = upgradeStoredConfig({
      root: { title: "Inline title" },
      content: [V0_CHART],
    });

    expect(result).toMatchObject({
      status: "ready",
      page: { root: { props: { schemaVersion: 5, title: "Inline title" } } },
    });
  });

  it("includes the migration error when a saved chart cannot be upgraded", () => {
    const invalid = {
      ...V2_LINE,
      props: { ...V2_LINE.props, vizConfig: { vizType: "unknown" } },
    };

    const result = upgradeStoredConfig(
      makeConfig({ version: 2, content: [invalid] }),
    );

    expect(result).toMatchObject({
      status: "unreadable",
      detail: expect.stringContaining("unknown"),
    });
  });

  it("preserves non-block arrays in block props", () => {
    const list = makeList();
    const config = makeConfig({ version: 2, content: [list] });

    const result = upgradeStoredConfig(config);

    assert(result.status === "ready");
    expect(result.page.content).toEqual([list]);
  });

  it("upgrades a frozen config without changing it", () => {
    const config = structuredClone(
      makeConfig({ version: 3, content: [V3_CHART] }),
    );
    const original = JSON.stringify(config);
    _deepFreeze(config);

    const result = upgradeStoredConfig(config);

    expect(result.status).toBe("ready");
    expect(JSON.stringify(config)).toBe(original);
  });

  it.each([undefined, 1, 2, 3, 4, 5])(
    "only reports nested charts that used the old shape in version %s",
    (version) => {
      const result = upgradeStoredConfig(makeOldPage(version));

      assert(result.status === "ready");
      expect(result.page.root.props?.schemaVersion).toBe(5);
      const changedBlockIds = version === undefined || version < 4
        ? ["nested"]
        : [];
      expect(result.changes).toEqual(
        changedBlockIds.map((blockId) => {
          return {
            blockId,
            kind: "old_form_in_column",
            detail: expect.any(String),
          };
        }),
      );
    },
  );
});

const SERIES_MIGRATIONS = [
  { vizType: "bar", oldKey: "yAxisKey", series: { key: "cases", renderAs: "bar" } },
  { vizType: "line", oldKey: "yAxisKey", series: { key: "cases", renderAs: "line" } },
  { vizType: "area", oldKey: "yAxisKey", series: { key: "cases", renderAs: "area" } },
  { vizType: "scatter", oldKey: "yAxisKey", series: { xKey: "month", key: "cases" } },
  {
    vizType: "bubble",
    oldKey: "yAxisKey",
    series: { xKey: "month", key: "cases", sizeKey: "population" },
  },
  { vizType: "radar", oldKey: "valueKey", series: { key: "cases" } },
] as const;

describe("mixed-version nested charts", () => {
  it.each(SERIES_MIGRATIONS)(
    "upgrades a v2 $vizType in a v5 page and retains its already-bound sibling",
    ({ vizType, oldKey, series }) => {
      const legacy = {
        ...V2_LINE,
        props: {
          ...V2_LINE.props,
          vizType,
          vizConfig: {
            vizType,
            [oldKey]: "cases",
            xAxisKey: "month",
            nameKey: "month",
            sizeKey: "population",
            curveType: "linear",
            withLegend: false,
          },
        },
      };
      const modern = makeChart({
        id: "name-keyed",
        version: 0,
        vizType,
        vizConfig: {
          vizType,
          [oldKey]: "unused-legacy-column",
          series: [{ ...series, label: "Current series" }],
        },
      });
      const bound = makeChart({ id: "bound" });
      const result = upgradeStoredConfig(
        makeConfig({
          version: 5,
          content: [makeColumns({ col1: [legacy, modern, bound] })],
        }),
      );

      assert(result.status === "ready");
      expect(result.page.content[0]?.props).toHaveProperty("col1", [
        {
          type: "DataViz",
          props: expect.objectContaining({
            columnBindingVersion: 0,
            vizConfig: expect.objectContaining({
              series: [expect.objectContaining(series)],
            }),
          }),
        },
        modern,
        bound,
      ]);
      expect(result.changes).toEqual([
        {
          blockId: "nested",
          kind: "old_form_in_column",
          detail: expect.stringMatching(/older form.*may look different/),
        },
      ]);
    },
  );

  it.each([
    { version: 3, reportedIds: ["nested"] },
    { version: 4, reportedIds: ["nested"] },
  ])("reports restored filter defaults in a V$version page", ({
    version,
    reportedIds,
  }) => {
    const stored = {
      ...V3_CHART,
      props: {
        ...V3_CHART.props,
        id: "stored-filters",
        globalFilterSubscription: { mode: "selected", subscribedFilterIds: ["county"] },
        localFilters: [],
      },
    };
    const result = upgradeStoredConfig(
      makeConfig({
        version,
        content: [makeColumns({ col1: [V3_CHART, stored] })],
      }),
    );
    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [
      {
        ...V3_CHART,
        props: {
          ...V3_CHART.props,
          columnBindingVersion: 0,
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
          localFilters: [],
        },
      },
      { ...stored, props: { ...stored.props, columnBindingVersion: 0 } },
    ]);
    expect(result.changes).toEqual(
      reportedIds.map((blockId) => {
        return {
          blockId,
          kind: "old_form_in_column",
          detail: expect.stringContaining("filter"),
        };
      }),
    );
  });

  it("reports each V5 chart with restored filters once, including explicit bindings", () => {
    const missing = { ...V3_CHART, props: { ...V3_CHART.props, columnBindingVersion: 0 } };
    const bound = {
      ...missing,
      props: { ...missing.props, id: "bound-missing", columnBindings: { columns: [] } },
    };
    const idBound = {
      ...missing,
      props: {
        ...missing.props,
        id: "id-bound-missing",
        columnBindingVersion: 1,
        globalFilterSubscription: { mode: "selected", subscribedFilterIds: ["county"] },
      },
    };
    const complete = {
      ...missing,
      props: {
        ...missing.props,
        id: "complete",
        globalFilterSubscription: { mode: "none", subscribedFilterIds: [] },
        localFilters: [],
      },
    };
    const oldViz = { ...V2_LINE, props: { ...V2_LINE.props, id: "old-viz", columnBindingVersion: 0 } };
    const result = upgradeStoredConfig(
      makeConfig({ version: 5, content: [makeColumns({ col1: [missing, bound, idBound, complete, oldViz] })] }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [
      { ...missing, props: { ...missing.props, globalFilterSubscription: { mode: "all", subscribedFilterIds: [] }, localFilters: [] } },
      { ...bound, props: { ...bound.props, globalFilterSubscription: { mode: "all", subscribedFilterIds: [] }, localFilters: [] } },
      { ...idBound, props: { ...idBound.props, localFilters: [] } },
      complete,
      {
        type: "DataViz",
        props: expect.objectContaining({
          id: "old-viz",
          vizConfig: expect.objectContaining({ series: [expect.objectContaining({ key: "cases" })] }),
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
          localFilters: [],
        }),
      },
    ]);
    expect(result.changes.map(({ blockId, kind }) => { return { blockId, kind }; })).toEqual([
      { blockId: "nested", kind: "old_form_in_column" },
      { blockId: "bound-missing", kind: "old_form_in_column" },
      { blockId: "id-bound-missing", kind: "old_form_in_column" },
      { blockId: "old-viz", kind: "old_form_in_column" },
    ]);
  });

  it("preserves a series chart and its selected filters next to a V2 line in a V2 page", () => {
    const modern = makeChart({
      id: "modern",
      version: 0,
      globalFilterSubscription: { mode: "selected", subscribedFilterIds: ["county"] },
      localFilters: [{
        id: "local",
        label: "County",
        columnName: "county",
        mode: "select_single",
        optionsRaw: "Kern,Marin",
        defaultValue: "Kern",
      }],
    });
    const result = upgradeStoredConfig(
      makeConfig({
        version: 2,
        content: [makeColumns({ col1: [V2_LINE, modern] })],
      }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [
      {
        type: "DataViz",
        props: expect.objectContaining({
          id: "nested",
          vizConfig: expect.objectContaining({
            series: [expect.objectContaining({ key: "cases" })],
          }),
        }),
      },
      modern,
    ]);
    expect(result.changes.map(({ blockId }) => { return blockId; })).toEqual(["nested"]);
  });

  it("preserves stable ID bindings through a V4 page and detached zone", () => {
    const bound = makeChart({
      id: "bound",
      globalFilterSubscription: { mode: "selected", subscribedFilterIds: ["county"] },
      globalFilterTargets: {
        county: { kind: "columnId", columnId: "month-id", authoringColumnName: "month" },
      },
    });
    const result = upgradeStoredConfig({
      ...makeConfig({
        version: 4,
        content: [makeCard({ content: [makeColumns({ col1: [bound] })] })],
      }),
      zones: { "removed:content": [bound] },
    });

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("content.0.props.col1", [bound]);
    expect(result.page.zones).toEqual({ "removed:content": [bound] });
    expect(result.changes).toEqual([]);
  });

  it("uses the ordinary binding marker for an ambiguous nested config without trying a V3 chart transform", () => {
    const ambiguous = {
      ...V2_LINE,
      props: {
        id: "ambiguous",
        nlQuery: V2_LINE.props.nlQuery,
        vizType: "line",
        globalFilterSubscription: { mode: "none", subscribedFilterIds: [] },
      },
    };
    const result = upgradeStoredConfig(
      makeConfig({ version: 2, content: [makeColumns({ col1: [ambiguous] })] }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [
      {
        ...ambiguous,
        props: { ...ambiguous.props, columnBindingVersion: 0, localFilters: [] },
      },
    ]);
    expect(result.changes).toMatchObject([
      { blockId: "ambiguous", kind: "old_form_in_column" },
    ]);
  });

  it("repairs a V2 line in a V4 layout without moving other charts to an older schema", () => {
    const latestInV4 = {
      ...V3_CHART,
      props: {
        ...V3_CHART.props,
        id: "current",
        localFilters: [],
        globalFilterSubscription: { mode: "none", subscribedFilterIds: [] },
      },
    };
    const result = upgradeStoredConfig(
      makeConfig({
        version: 4,
        content: [makeColumns({ col1: [V2_LINE, latestInV4] })],
      }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [
      {
        type: "DataViz",
        props: expect.objectContaining({
          id: "nested",
          vizConfig: expect.objectContaining({
            series: [expect.objectContaining({ key: "cases" })],
          }),
        }),
      },
      {
        ...latestInV4,
        props: { ...latestInV4.props, columnBindingVersion: 0 },
      },
    ]);
    expect(result.changes.map(({ blockId }) => { return blockId; })).toEqual(["nested"]);
  });

  it.each([
    { version: 0, chart: V0_CHART },
    {
      version: 1,
      chart: {
        type: "DataViz",
        props: {
          id: "nested",
          nlQuery: { prompt: "Cases by month", rawSql: SQL, generations: [] },
        },
      },
    },
  ])("starts a nested v$version chart at its own query format", ({ chart }) => {
    const result = upgradeStoredConfig(
      makeConfig({ version: 5, content: [makeColumns({ col1: [chart] })] }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [
      {
        type: "DataViz",
        props: expect.objectContaining({
          id: "nested",
          vizConfig: { vizType: "table" },
          nlQuery: expect.objectContaining({ rawSql: SQL }),
          columnBindingVersion: 0,
        }),
      },
    ]);
    expect(result.changes).toMatchObject([
      { blockId: "nested", kind: "old_form_in_column" },
    ]);
  });

  it("repairs a detached legacy chart even when the top-level chart stays unchanged", () => {
    const top = { ...V2_LINE, props: { ...V2_LINE.props, id: "top" } };
    const result = upgradeStoredConfig({
      ...makeConfig({ version: 5, content: [top] }),
      zones: { "removed:content": [V2_LINE] },
    });

    assert(result.status === "ready");
    expect(result.page.content).toEqual([top]);
    expect(result.page.zones).toMatchObject({
      "removed:content": [{ props: { vizConfig: { series: [{ key: "cases" }] } } }],
    });
    expect(result.changes).toMatchObject([
      { blockId: "nested", kind: "old_form_in_column" },
    ]);
  });

  it("retains existing page and chart filter settings when repairing a v2 chart shape", () => {
    const globalFilterSubscription = { mode: "selected", subscribedFilterIds: ["county"] };
    const localFilters = [{
      id: "local",
      label: "County",
      columnName: "county",
      mode: "select_single",
      optionsRaw: "Kern,Marin",
      defaultValue: "Kern",
    }];
    const chart = { ...V2_LINE, props: { ...V2_LINE.props, globalFilterSubscription, localFilters } };
    const result = upgradeStoredConfig(
      makeConfig({ version: 5, content: [makeColumns({ col1: [chart] })] }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [
      {
        type: "DataViz",
        props: expect.objectContaining({
          vizConfig: expect.objectContaining({ series: [expect.objectContaining({ key: "cases" })] }),
          globalFilterSubscription,
          localFilters,
        }),
      },
    ]);
  });

  it.each([
    { vizType: "table" },
    { vizType: "pie", nameKey: "county", valueKey: "cases" },
    { vizType: "funnel", nameKey: "county", valueKey: "cases" },
    { vizType: "line", xAxisKey: "month" },
    { vizType: "line", yAxisKey: "cases", series: "invalid" },
  ])("leaves an ambiguous $vizType config at the page's version", (vizConfig) => {
    const chart = {
      ...V2_LINE,
      props: { ...V2_LINE.props, vizType: vizConfig.vizType, vizConfig },
    };
    const result = upgradeStoredConfig(
      makeConfig({ version: 5, content: [makeColumns({ col1: [chart] })] }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [chart]);
    expect(result.changes).toEqual([]);
  });

  it("leaves an incomplete query with no visualization type alone", () => {
    const chart = {
      type: "DataViz",
      props: { id: "incomplete", nlQuery: { prompt: "No saved query" } },
    };
    const result = upgradeStoredConfig(
      makeConfig({ version: 5, content: [makeColumns({ col1: [chart] })] }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [chart]);
    expect(result.changes).toEqual([]);
  });

  it("does not infer a name-keyed form from an explicitly ID-bound chart", () => {
    const vizConfig = { vizType: "line", xAxisKey: "month-id", yAxisKey: "cases-id" };
    const chart = makeChart({ version: 1, vizType: "line", vizConfig });
    const result = upgradeStoredConfig(
      makeConfig({ version: 5, content: [makeColumns({ col1: [chart] })] }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [chart]);
    expect(result.changes).toEqual([]);
  });
});
