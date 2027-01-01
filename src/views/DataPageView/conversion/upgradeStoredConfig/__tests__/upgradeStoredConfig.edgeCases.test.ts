import { assert, describe, expect, it } from "vitest";
import {
  makeChart,
  makeColumns,
  makeConfig,
  V2_LINE,
} from "../../__tests__/makeAvaPageConfigs";
import { upgradeStoredConfig } from "../upgradeStoredConfig";

describe("mixed-version nested charts", () => {
  it("repairs a detached legacy chart even when the top-level chart stays unchanged", () => {
    const top = { ...V2_LINE, props: { ...V2_LINE.props, id: "top" } };
    const result = upgradeStoredConfig({
      ...makeConfig({ version: 5, content: [top] }),
      zones: { "removed:content": [V2_LINE] },
    });

    assert(result.status === "ready");
    expect(result.page.content).toEqual([top]);
    expect(result.page.zones).toMatchObject({
      "removed:content": [
        { props: { vizConfig: { series: [{ key: "cases" }] } } },
      ],
    });
    expect(result.changes).toMatchObject([
      { blockId: "nested", kind: "old_form_in_column" },
    ]);
  });

  it("retains existing page and chart filter settings when repairing a v2 chart shape", () => {
    const globalFilterSubscription = {
      mode: "selected",
      subscribedFilterIds: ["county"],
    };
    const localFilters = [
      {
        id: "local",
        label: "County",
        columnName: "county",
        mode: "select_single",
        optionsRaw: "Kern,Marin",
        defaultValue: "Kern",
      },
    ];
    const chart = {
      ...V2_LINE,
      props: { ...V2_LINE.props, globalFilterSubscription, localFilters },
    };
    const result = upgradeStoredConfig(
      makeConfig({ version: 5, content: [makeColumns({ col1: [chart] })] }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [
      {
        type: "DataViz",
        props: expect.objectContaining({
          vizConfig: expect.objectContaining({
            series: [expect.objectContaining({ key: "cases" })],
          }),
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
  ])(
    "leaves an ambiguous $vizType config at the page's version",
    (vizConfig) => {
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
    },
  );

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
    const vizConfig = {
      vizType: "line",
      xAxisKey: "month-id",
      yAxisKey: "cases-id",
    };
    const chart = makeChart({ version: 1, vizType: "line", vizConfig });
    const result = upgradeStoredConfig(
      makeConfig({ version: 5, content: [makeColumns({ col1: [chart] })] }),
    );

    assert(result.status === "ready");
    expect(result.page.content[0]?.props).toHaveProperty("col1", [chart]);
    expect(result.changes).toEqual([]);
  });
});
