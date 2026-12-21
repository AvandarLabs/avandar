/**
 * A chat answer replaces the explorer's query with one the user did not
 * write, so a chart left over from the previous answer cannot be assumed to
 * fit it. These tests drive the real `DataExplorerStateManager` through the
 * dispatch sequence the chat uses, and through a manual SQL edit, which must
 * keep the user's chart.
 */
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@/test-utils";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaBarChartVizConfig } from "$/models/vizs/AvaBarChartVizConfig/AvaBarChartVizConfig.types";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { RenderHookResult } from "@testing-library/react";
import type { ReactNode } from "react";

const QUARTER_ID = "quarter" as QueryColumn.Id;
const REVENUE_ID = "revenue" as QueryColumn.Id;
const COUNTY_ID = "county" as QueryColumn.Id;
const CASES_ID = "cases" as QueryColumn.Id;

const CHART_COLUMNS: readonly QueryResult.ColumnWithId[] = [
  { id: QUARTER_ID, name: "quarter", dataType: "varchar" },
  { id: REVENUE_ID, name: "revenue", dataType: "double" },
];

const UNRELATED_COLUMNS: readonly QueryResult.ColumnWithId[] = [
  { id: COUNTY_ID, name: "county", dataType: "varchar" },
  { id: CASES_ID, name: "cases", dataType: "double" },
];

const BAR_CONFIG: AvaBarChartVizConfig = {
  vizType: "bar",
  xAxisKey: QUARTER_ID,
  series: [{ renderAs: "bar", key: REVENUE_ID }],
  layout: "stack",
  withLegend: false,
};

type StateManagerHook = RenderHookResult<
  ReturnType<typeof DataExplorerStateManager.useContext>,
  unknown
>["result"];

function _Wrapper({ children }: { children: ReactNode }): ReactNode {
  return (
    <DataExplorerStateManager.Provider>
      {children}
    </DataExplorerStateManager.Provider>
  );
}

/** A state manager showing `BAR_CONFIG` over the result of `select 1`. */
function _renderWithBarChart(): StateManagerHook {
  const { result } = renderHook(
    () => {
      return DataExplorerStateManager.useContext();
    },
    { wrapper: _Wrapper },
  );
  act(() => {
    result.current[1].setRawSql("select 1");
    result.current[1].setVizConfig(BAR_CONFIG);
    result.current[1].syncVizFromQueryResult(CHART_COLUMNS);
  });
  return result;
}

/** Dispatches what the chat dispatches to put an answer's SQL on screen. */
function _applyChatAnswer(options: {
  result: StateManagerHook;
  sql: string;
  chartType?: AvaVizConfig.Type;
}): void {
  const { result, sql, chartType } = options;
  act(() => {
    result.current[1].setRawSql(sql);
    result.current[1].applyChatQueryViz(chartType);
  });
}

function _sync(options: {
  result: StateManagerHook;
  columns: readonly QueryResult.ColumnWithId[];
}): void {
  const { result, columns } = options;
  act(() => {
    result.current[1].syncVizFromQueryResult(columns);
  });
}

describe("Data Explorer chart after a chat answer", () => {
  it("shows the table when an answer without a chart returns columns the chart cannot read", () => {
    const result = _renderWithBarChart();

    _applyChatAnswer({ result, sql: "select 2" });
    _sync({ result, columns: UNRELATED_COLUMNS });

    expect(result.current[0].vizConfig).toStrictEqual({ vizType: "table" });
    expect(result.current[0].vizConfigMemory.bar).toStrictEqual(BAR_CONFIG);
    expect(result.current[0].pendingChatQuery).toBeUndefined();
  });

  it("keeps the chart when an answer without a chart returns the columns it reads", () => {
    const result = _renderWithBarChart();

    _applyChatAnswer({ result, sql: "select 1 where year = 2025" });
    _sync({ result, columns: CHART_COLUMNS });

    expect(result.current[0].vizConfig).toStrictEqual(BAR_CONFIG);
    expect(result.current[0].pendingChatQuery).toBeUndefined();
  });

  it("builds an answer's chart from its own columns when the type is already showing", () => {
    const result = _renderWithBarChart();

    _applyChatAnswer({ result, sql: "select 2", chartType: "bar" });
    _sync({ result, columns: UNRELATED_COLUMNS });

    expect(result.current[0].vizConfig).toMatchObject({
      vizType: "bar",
      xAxisKey: COUNTY_ID,
      series: [{ key: CASES_ID }],
      layout: "group",
      withLegend: true,
    });
    expect(result.current[0].vizConfigMemory.bar).toStrictEqual(BAR_CONFIG);
  });

  it("shows rows when even a fresh requested chart has no numeric series", () => {
    const result = _renderWithBarChart();
    _applyChatAnswer({
      result,
      sql: "select county from cases",
      chartType: "bar",
    });
    _sync({ result, columns: UNRELATED_COLUMNS.slice(0, 1) });

    expect(result.current[0].vizConfig).toStrictEqual({ vizType: "table" });
    expect(result.current[0].vizConfigMemory.bar).toStrictEqual(BAR_CONFIG);
  });

  it("remembers the full comparison instead of dropping a missing series", () => {
    const result = _renderWithBarChart();
    const comparison: AvaBarChartVizConfig = {
      ...BAR_CONFIG,
      series: [...BAR_CONFIG.series, { renderAs: "bar", key: CASES_ID }],
    };
    act(() => {
      result.current[1].setVizConfig(comparison);
    });
    _applyChatAnswer({ result, sql: "select quarter, revenue from sales" });
    _sync({ result, columns: CHART_COLUMNS });

    expect(result.current[0].vizConfig).toStrictEqual({ vizType: "table" });
    act(() => {
      result.current[1].setActiveVizType("bar");
    });
    expect(result.current[0].vizConfig).toStrictEqual(comparison);
  });

  it("restores the latest plugin settings with the newly picked columns after fallback", () => {
    const result = _renderWithBarChart();
    const plugin: AvaVizConfig.Plugin = {
      vizType: "plugin",
      pluginId: "sales",
      pluginVizId: "ranking",
      columnSettings: { value: REVENUE_ID },
      settings: { count: 10 },
    };
    act(() => {
      result.current[1].setVizConfig(plugin);
      result.current[1].setActiveVizType("table");
      result.current[1].setActiveVizType(plugin);
      result.current[1].setVizConfig({ ...plugin, settings: { count: 20 } });
    });
    _applyChatAnswer({ result, sql: "select county, cases from reports" });
    _sync({ result, columns: UNRELATED_COLUMNS });
    expect(result.current[0].vizConfig.vizType).toBe("table");

    act(() => {
      result.current[1].setActiveVizType({
        ...plugin,
        columnSettings: { value: CASES_ID },
      });
    });
    expect(result.current[0].vizConfig).toMatchObject({
      columnSettings: { value: CASES_ID },
      settings: { count: 20 },
    });
  });

  it("preserves the chart when a failed chat query is retried manually", () => {
    const result = _renderWithBarChart();
    _applyChatAnswer({ result, sql: "select 2" });
    act(() => {
      result.current[1].setLastQueryError("query failed");
    });
    expect(result.current[0].pendingChatQuery).toBeUndefined();
    act(() => {
      result.current[1].setRawSql("select 2");
    });
    _sync({ result, columns: UNRELATED_COLUMNS });
    expect(result.current[0].vizConfig).toStrictEqual(BAR_CONFIG);
  });

  it("preserves the chart on a manual submission of the pending SQL", () => {
    const result = _renderWithBarChart();
    _applyChatAnswer({ result, sql: "select 2" });
    act(() => {
      result.current[1].setRawSql("select 2");
    });
    _sync({ result, columns: UNRELATED_COLUMNS });
    expect(result.current[0].vizConfig).toStrictEqual(BAR_CONFIG);
  });

  it("builds an answer's chart of another type from its own columns", () => {
    const result = _renderWithBarChart();

    _applyChatAnswer({ result, sql: "select 2", chartType: "line" });
    expect(result.current[0].vizConfig.vizType).toBe("line");
    _sync({ result, columns: UNRELATED_COLUMNS });

    expect(result.current[0].vizConfig).toMatchObject({
      vizType: "line",
      xAxisKey: COUNTY_ID,
      series: [{ key: CASES_ID }],
    });
  });

  it("keeps an answer's chart settings when its columns still resolve", () => {
    const result = _renderWithBarChart();

    _applyChatAnswer({ result, sql: "select 1 limit 5", chartType: "bar" });
    _sync({ result, columns: CHART_COLUMNS });

    expect(result.current[0].vizConfig).toStrictEqual(BAR_CONFIG);
  });

  it("keeps the user's chart and its columns after a manual SQL edit", () => {
    const result = _renderWithBarChart();

    act(() => {
      result.current[1].setRawSql("select 2");
    });
    _sync({ result, columns: UNRELATED_COLUMNS });

    expect(result.current[0].vizConfig).toStrictEqual(BAR_CONFIG);
  });

  it("leaves the chart alone when the SQL changed after the chat answer", () => {
    const result = _renderWithBarChart();

    _applyChatAnswer({ result, sql: "select 2" });
    act(() => {
      result.current[1].setRawSql("select 3");
    });
    _sync({ result, columns: UNRELATED_COLUMNS });

    expect(result.current[0].vizConfig).toStrictEqual(BAR_CONFIG);
    expect(result.current[0].pendingChatQuery).toBeUndefined();
  });

  it("does not apply a pending URL chart to an unrelated chat answer", () => {
    const result = _renderWithBarChart();
    act(() => {
      result.current[1].restoreVizConfigFromUrl({
        vizType: "bar",
        xAxisKey: "quarter",
        series: [{ renderAs: "bar", key: "revenue" }],
        layout: "stack",
        withLegend: false,
      });
    });
    _applyChatAnswer({ result, sql: "select 2", chartType: "bar" });
    _sync({ result, columns: CHART_COLUMNS });
    expect(result.current[0].vizConfig).toMatchObject({
      vizType: "bar",
      layout: "group",
    });
  });

  it("leaves a chart type the user picked after the chat answer", () => {
    const result = _renderWithBarChart();

    _applyChatAnswer({ result, sql: "select 2" });
    act(() => {
      result.current[1].setActiveVizType("line");
    });
    _sync({ result, columns: UNRELATED_COLUMNS });

    expect(result.current[0].vizConfig).toMatchObject({
      vizType: "line",
      xAxisKey: QUARTER_ID,
    });
  });
});
