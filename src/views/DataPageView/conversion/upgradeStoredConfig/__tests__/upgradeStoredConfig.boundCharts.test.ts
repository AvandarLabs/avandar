import { assert, describe, expect, it } from "vitest";
import {
  makeCard,
  makeChart,
  makeColumns,
  makeConfig,
  SQL,
  V0_CHART,
  V2_LINE,
  V3_CHART,
} from "../../__tests__/makeAvaPageConfigs";
import { upgradeStoredConfig } from "../upgradeStoredConfig";

describe("mixed-version nested charts", () => {
  it("preserves a series chart and its selected filters next to a V2 line in a V2 page", () => {
    const modern = makeChart({
      id: "modern",
      version: 0,
      globalFilterSubscription: {
        mode: "selected",
        subscribedFilterIds: ["county"],
      },
      localFilters: [
        {
          id: "local",
          label: "County",
          columnName: "county",
          mode: "select_single",
          optionsRaw: "Kern,Marin",
          defaultValue: "Kern",
        },
      ],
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
    expect(
      result.changes.map(({ blockId }) => {
        return blockId;
      }),
    ).toEqual(["nested"]);
  });

  it("preserves stable ID bindings through a V4 page and detached zone", () => {
    const bound = makeChart({
      id: "bound",
      globalFilterSubscription: {
        mode: "selected",
        subscribedFilterIds: ["county"],
      },
      globalFilterTargets: {
        county: {
          kind: "columnId",
          columnId: "month-id",
          authoringColumnName: "month",
        },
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
    expect(result.page.content[0]?.props).toHaveProperty(
      "content.0.props.col1",
      [bound],
    );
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
        props: {
          ...ambiguous.props,
          columnBindingVersion: 0,
          localFilters: [],
        },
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
    expect(
      result.changes.map(({ blockId }) => {
        return blockId;
      }),
    ).toEqual(["nested"]);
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
});
