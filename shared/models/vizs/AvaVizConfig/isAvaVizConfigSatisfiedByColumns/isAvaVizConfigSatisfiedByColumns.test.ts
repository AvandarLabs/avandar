import { describe, expect, it } from "vitest";
import { isAvaVizConfigSatisfiedByColumns } from "$/models/vizs/AvaVizConfig/isAvaVizConfigSatisfiedByColumns/isAvaVizConfigSatisfiedByColumns.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";

const QUARTER_ID = "quarter" as QueryColumn.Id;
const REVENUE_ID = "revenue" as QueryColumn.Id;
const PROFIT_ID = "profit" as QueryColumn.Id;
const GONE_ID = "gone" as QueryColumn.Id;

const COLUMNS: readonly QueryResult.ColumnWithId[] = [
  { id: QUARTER_ID, name: "quarter", dataType: "varchar" },
  { id: REVENUE_ID, name: "revenue", dataType: "double" },
  { id: PROFIT_ID, name: "profit", dataType: "double" },
];

/** One config per chart type whose every column is in `COLUMNS`. */
const SATISFIED_CONFIGS: readonly AvaVizConfig.T[] = [
  { vizType: "table" },
  {
    vizType: "bar",
    xAxisKey: QUARTER_ID,
    series: [{ renderAs: "bar", key: REVENUE_ID }],
    layout: "group",
    withLegend: true,
  },
  {
    vizType: "line",
    xAxisKey: QUARTER_ID,
    series: [{ renderAs: "line", key: REVENUE_ID }],
    withLegend: true,
  },
  {
    vizType: "area",
    xAxisKey: QUARTER_ID,
    series: [{ renderAs: "area", key: REVENUE_ID }],
    layout: "default",
    withLegend: true,
  },
  { vizType: "scatter", series: [{ key: REVENUE_ID, xKey: PROFIT_ID }] },
  {
    vizType: "pie",
    nameKey: QUARTER_ID,
    valueKey: REVENUE_ID,
    isDonut: false,
    withLabels: false,
    labelsType: "value",
  },
  { vizType: "funnel", nameKey: QUARTER_ID, valueKey: REVENUE_ID },
  {
    vizType: "radar",
    nameKey: QUARTER_ID,
    series: [{ key: REVENUE_ID }],
    withLegend: true,
  },
  {
    vizType: "bubble",
    series: [{ key: REVENUE_ID, xKey: PROFIT_ID, sizeKey: PROFIT_ID }],
  },
  {
    vizType: "plugin",
    pluginId: "plugin",
    pluginVizId: "viz",
    columnSettings: { date: QUARTER_ID, unset: undefined },
    settings: {},
  },
];

/** One config per chart type that reads a column `COLUMNS` does not have. */
const STALE_CONFIGS: readonly AvaVizConfig.T[] = [
  {
    vizType: "bar",
    xAxisKey: GONE_ID,
    series: [{ renderAs: "bar", key: REVENUE_ID }],
    layout: "group",
    withLegend: true,
  },
  {
    vizType: "line",
    xAxisKey: QUARTER_ID,
    series: [
      { renderAs: "line", key: REVENUE_ID },
      { renderAs: "line", key: GONE_ID },
    ],
    withLegend: true,
  },
  { vizType: "scatter", series: [{ key: REVENUE_ID, xKey: GONE_ID }] },
  {
    vizType: "pie",
    nameKey: QUARTER_ID,
    valueKey: GONE_ID,
    isDonut: false,
    withLabels: false,
    labelsType: "value",
  },
  {
    vizType: "radar",
    nameKey: GONE_ID,
    series: [{ key: REVENUE_ID }],
    withLegend: true,
  },
  {
    vizType: "bubble",
    series: [{ key: REVENUE_ID, xKey: PROFIT_ID, sizeKey: GONE_ID }],
  },
  {
    vizType: "plugin",
    pluginId: "plugin",
    pluginVizId: "viz",
    columnSettings: { date: GONE_ID },
    settings: {},
  },
];

/** One config per shape of required slot, with that slot left empty. */
const INCOMPLETE_CONFIGS: readonly AvaVizConfig.T[] = [
  {
    vizType: "bar",
    xAxisKey: undefined,
    series: [{ renderAs: "bar", key: REVENUE_ID }],
    layout: "group",
    withLegend: true,
  },
  {
    vizType: "area",
    xAxisKey: QUARTER_ID,
    series: [],
    layout: "default",
    withLegend: true,
  },
  { vizType: "scatter", series: [] },
  { vizType: "funnel", nameKey: QUARTER_ID, valueKey: undefined },
  {
    vizType: "radar",
    nameKey: undefined,
    series: [{ key: REVENUE_ID }],
    withLegend: true,
  },
  { vizType: "bubble", series: [] },
];

describe("isAvaVizConfigSatisfiedByColumns", () => {
  it("rejects an empty coordinate name like the chart renderer", () => {
    const config: AvaVizConfig.T = {
      vizType: "scatter",
      series: [{ key: REVENUE_ID, xKey: PROFIT_ID }],
    };
    const columns = COLUMNS.map((column) => {
      return column.id === PROFIT_ID ? { ...column, name: "" } : column;
    });
    expect(isAvaVizConfigSatisfiedByColumns({ config, columns })).toBe(false);
  });

  it.each(SATISFIED_CONFIGS)(
    "accepts a $vizType config whose columns are all in the result",
    (config) => {
      expect(
        isAvaVizConfigSatisfiedByColumns({ config, columns: COLUMNS }),
      ).toBe(true);
    },
  );

  it.each(STALE_CONFIGS)(
    "rejects a $vizType config that reads a column the result lacks",
    (config) => {
      expect(
        isAvaVizConfigSatisfiedByColumns({ config, columns: COLUMNS }),
      ).toBe(false);
    },
  );

  it.each(INCOMPLETE_CONFIGS)(
    "rejects a $vizType config with an empty required slot",
    (config) => {
      expect(
        isAvaVizConfigSatisfiedByColumns({ config, columns: COLUMNS }),
      ).toBe(false);
    },
  );
});
