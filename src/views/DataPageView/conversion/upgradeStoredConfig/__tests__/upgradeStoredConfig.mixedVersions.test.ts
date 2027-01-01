import { assert, describe, expect, it } from "vitest";
import {
  makeChart,
  makeColumns,
  makeConfig,
  V2_LINE,
  V3_CHART,
} from "../../__tests__/makeAvaPageConfigs";
import { upgradeStoredConfig } from "../upgradeStoredConfig";

const SERIES_MIGRATIONS = [
  {
    vizType: "bar",
    oldKey: "yAxisKey",
    series: { key: "cases", renderAs: "bar" },
  },
  {
    vizType: "line",
    oldKey: "yAxisKey",
    series: { key: "cases", renderAs: "line" },
  },
  {
    vizType: "area",
    oldKey: "yAxisKey",
    series: { key: "cases", renderAs: "area" },
  },
  {
    vizType: "scatter",
    oldKey: "yAxisKey",
    series: { xKey: "month", key: "cases" },
  },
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
  ])(
    "reports restored filter defaults in a V$version page",
    ({ version, reportedIds }) => {
      const stored = {
        ...V3_CHART,
        props: {
          ...V3_CHART.props,
          id: "stored-filters",
          globalFilterSubscription: {
            mode: "selected",
            subscribedFilterIds: ["county"],
          },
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
    },
  );

  it("reports each V5 chart with restored filters once, including explicit bindings", () => {
    const missing = {
      ...V3_CHART,
      props: { ...V3_CHART.props, columnBindingVersion: 0 },
    };
    const bound = {
      ...missing,
      props: {
        ...missing.props,
        id: "bound-missing",
        columnBindings: { columns: [] },
      },
    };
    const idBound = {
      ...missing,
      props: {
        ...missing.props,
        id: "id-bound-missing",
        columnBindingVersion: 1,
        globalFilterSubscription: {
          mode: "selected",
          subscribedFilterIds: ["county"],
        },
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
    const oldViz = {
      ...V2_LINE,
      props: { ...V2_LINE.props, id: "old-viz", columnBindingVersion: 0 },
    };
    const result = upgradeStoredConfig(
      makeConfig({
        version: 5,
        content: [
          makeColumns({ col1: [missing, bound, idBound, complete, oldViz] }),
        ],
      }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [
      {
        ...missing,
        props: {
          ...missing.props,
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
          localFilters: [],
        },
      },
      {
        ...bound,
        props: {
          ...bound.props,
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
          localFilters: [],
        },
      },
      { ...idBound, props: { ...idBound.props, localFilters: [] } },
      complete,
      {
        type: "DataViz",
        props: expect.objectContaining({
          id: "old-viz",
          vizConfig: expect.objectContaining({
            series: [expect.objectContaining({ key: "cases" })],
          }),
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
          localFilters: [],
        }),
      },
    ]);
    expect(
      result.changes.map(({ blockId, kind }) => {
        return { blockId, kind };
      }),
    ).toEqual([
      { blockId: "nested", kind: "old_form_in_column" },
      { blockId: "bound-missing", kind: "old_form_in_column" },
      { blockId: "id-bound-missing", kind: "old_form_in_column" },
      { blockId: "old-viz", kind: "old_form_in_column" },
    ]);
  });
});
