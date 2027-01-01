/** Conversion of saved charts, maps, embedded content, and typed tables. */
import { prop } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import {
  BINDINGS,
  SQL,
  UI_BAR,
  makeChart,
} from "../../__tests__/makeAvaPageConfigs";
import { convertGadgetBlock } from "../convertGadgetBlock";
import type { GenericBlock } from "../../upgradeStoredConfig/upgradeStoredConfig";

function _convert(block: GenericBlock): ReturnType<typeof convertGadgetBlock> {
  return convertGadgetBlock({
    block,
    getId: () => {
      return block.props.id;
    },
  });
}

describe("convertGadgetBlock", () => {
  it("keeps an ID-keyed chart's saved style while its axis and series await query results", () => {
    const vizConfig = {
      vizType: "bar",
      series: [],
      layout: "stack",
      barGap: "none",
      withLegend: true,
      chartStyle: { yAxis: { label: "Confirmed cases" } },
    };
    const { block, changes } = _convert(makeChart({ vizConfig }));

    expect(block?.settings).toMatchObject({
      columns: { keyedBy: "columnId", vizConfig },
    });
    expect(changes).toEqual([]);
  });

  it.each([
    { vizType: "line", series: [], withLegend: false },
    { vizType: "area", series: [], layout: "split", withLegend: false },
    { vizType: "scatter", series: [] },
    { vizType: "bubble", series: [] },
    { vizType: "radar", series: [], withLegend: true },
    { vizType: "pie", isDonut: true, withLabels: true, labelsType: "value" },
    { vizType: "funnel", nameKey: "month", seriesColors: { March: "#123456" } },
  ])("keeps a saved $vizType before its columns are set", (vizConfig) => {
    const { block, changes } = _convert(
      makeChart({ version: 0, vizType: vizConfig.vizType, vizConfig }),
    );

    expect(block?.settings).toMatchObject({
      columns: { keyedBy: "columnName", vizConfig },
    });
    expect(changes).toEqual([]);
  });

  it.each([
    {
      field: "series mark",
      vizConfig: { ...UI_BAR, series: [{ key: "cases", renderAs: "invalid" }] },
    },
    { field: "layout", vizConfig: { ...UI_BAR, layout: "invalid" } },
    { field: "legend", vizConfig: { ...UI_BAR, withLegend: "false" } },
    {
      field: "axis style",
      vizConfig: { ...UI_BAR, chartStyle: { yAxis: { min: "zero" } } },
    },
    {
      field: "scatter X column",
      vizConfig: {
        vizType: "scatter",
        series: [{ key: "cases", xKey: false }],
      },
    },
  ])("shows a table and reports a malformed $field", ({ vizConfig }) => {
    const { block, changes } = _convert(
      makeChart({ version: 0, vizType: vizConfig.vizType, vizConfig }),
    );

    expect(block?.settings).toMatchObject({
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    });
    expect(changes.map(prop("kind"))).toEqual(["chart_settings_unreadable"]);
  });

  it("shows a table and reports unreadable series settings", () => {
    const { block, changes } = _convert(
      makeChart({ version: 0, vizConfig: { vizType: "bar", series: "?" } }),
    );

    expect(block?.settings).toMatchObject({
      query: { sql: SQL },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    });
    expect(changes.map(prop("kind"))).toEqual(["chart_settings_unreadable"]);
  });

  it("keeps a valid column registry when an ID-keyed chart falls back to a table", () => {
    const { block, changes } = _convert(
      makeChart({
        vizConfig: { vizType: "bar", series: [null] },
        columnBindings: BINDINGS,
      }),
    );

    expect(block?.settings).toMatchObject({
      columns: {
        keyedBy: "columnId",
        vizConfig: { vizType: "table" },
        registry: BINDINGS,
      },
    });
    expect(changes.map(prop("kind"))).toEqual(["chart_settings_unreadable"]);
  });

  it("keeps a chart's query usable when the column registry is unreadable", () => {
    const { block, changes } = _convert(
      makeChart({ columnBindings: { ...BINDINGS, columns: [{ id: "gone" }] } }),
    );

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(true);
    expect(block.settings).toMatchObject({
      query: { sql: SQL },
      columns: { vizConfig: { vizType: "table" } },
    });
    expect(changes.map(prop("kind"))).toEqual(["chart_settings_unreadable"]);
  });

  it("keeps plugin chart settings and their column names", () => {
    const vizConfig = {
      vizType: "plugin",
      pluginId: "sample",
      pluginVizId: "chart",
      columnSettings: { category: "month" },
      settings: { label: "Cases" },
    };
    const { block, changes } = _convert(
      makeChart({ version: 0, vizType: "plugin", vizConfig }),
    );

    expect(block?.settings).toMatchObject({
      columns: { keyedBy: "columnName", vizConfig },
    });
    expect(changes).toEqual([]);
  });
});
