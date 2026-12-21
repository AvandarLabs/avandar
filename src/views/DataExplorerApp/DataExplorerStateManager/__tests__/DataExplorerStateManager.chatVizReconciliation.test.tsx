/**
 * Behavioral tests for chat-aware visualization reconciliation in
 * `DataExplorerStateManager`: follow-up chat answers fall back to `table` when
 * new columns break the current chart, keep the chart when columns still match,
 * re-hydrate explicit chart requests on new columns, and never disturb manual
 * edits (which continue preserving user-owned column IDs).
 */
import { describe, expect, it } from "vitest";
import { DataExplorerIdentityTestFixtures } from "./DataExplorerIdentityTestFixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { AvaBarChartVizConfig } from "$/models/vizs/AvaBarChartVizConfig/AvaBarChartVizConfig.types";
import type { AvaLineChartVizConfig } from "$/models/vizs/AvaLineChartVizConfig/AvaLineChartVizConfig.types";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";

const { act, _renderStateManager } = DataExplorerIdentityTestFixtures;

const WEEKLY_COLUMNS: readonly QueryResult.ColumnWithId[] = [
  { id: "week" as QueryColumn.Id, name: "week", dataType: "date" },
  { id: "cases" as QueryColumn.Id, name: "cases", dataType: "bigint" },
];

const DUPLICATE_COLUMNS: readonly QueryResult.ColumnWithId[] = [
  { id: "record_id" as QueryColumn.Id, name: "record_id", dataType: "varchar" },
  { id: "email" as QueryColumn.Id, name: "email", dataType: "varchar" },
];

const REGION_COLUMNS: readonly QueryResult.ColumnWithId[] = [
  { id: "region" as QueryColumn.Id, name: "region", dataType: "varchar" },
  { id: "total" as QueryColumn.Id, name: "total", dataType: "double" },
];

const STYLED_LINE_CONFIG: AvaLineChartVizConfig = {
  vizType: "line",
  xAxisKey: "week" as QueryColumn.Id,
  series: [
    {
      renderAs: "line",
      key: "cases" as QueryColumn.Id,
      curveType: "monotone",
      color: "#1563fe",
    },
  ],
  withLegend: true,
  chartStyle: {
    xAxis: { label: "Week" },
    grid: { color: "#d9e0e7" },
  },
};

const PLUGIN_EPICURVE_CONFIG: AvaVizConfig.Plugin = {
  vizType: "plugin",
  pluginId: "avandar.epidemiology",
  pluginVizId: "epicurve",
  columnSettings: {
    date: "week" as QueryColumn.Id,
    cases: "cases" as QueryColumn.Id,
  },
  settings: { bin: "week" },
};

describe("Data Explorer chat viz reconciliation", () => {
  it("falls back to table and remembers the chart when a non-chart chat follow-up returns incompatible columns", () => {
    const { result } = _renderStateManager();

    act(() => {
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
    });
    act(() => {
      result.current[1].setRawSql("SELECT record_id, email FROM requests");
      result.current[1].prepareVizForChatQuery(undefined);
    });
    act(() => {
      result.current[1].syncVizFromQueryResult(DUPLICATE_COLUMNS);
    });

    expect(result.current[0].vizConfig).toStrictEqual({ vizType: "table" });
    expect(result.current[0].vizConfigMemory.line).toStrictEqual(
      STYLED_LINE_CONFIG,
    );
    expect(result.current[0].pendingChatViz).toBeUndefined();
  });

  it("falls back to table and remembers a plugin chart when a non-chart chat follow-up drops its bound columns", () => {
    const { result } = _renderStateManager();

    act(() => {
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
      result.current[1].setActiveVizType(PLUGIN_EPICURVE_CONFIG);
    });
    act(() => {
      result.current[1].setRawSql("SELECT record_id, email FROM requests");
      result.current[1].prepareVizForChatQuery(undefined);
    });
    act(() => {
      result.current[1].syncVizFromQueryResult(DUPLICATE_COLUMNS);
    });

    expect(result.current[0].vizConfig).toStrictEqual({ vizType: "table" });
    expect(
      result.current[0].pluginVizConfigMemory["avandar.epidemiology/epicurve"],
    ).toStrictEqual(PLUGIN_EPICURVE_CONFIG);
  });

  it("keeps the active chart when a non-chart chat follow-up returns compatible columns", () => {
    const { result } = _renderStateManager();

    act(() => {
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
    });
    act(() => {
      result.current[1].setRawSql(
        "SELECT week, cases FROM requests WHERE region = 'North'",
      );
      result.current[1].prepareVizForChatQuery(undefined);
    });
    act(() => {
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
    });

    expect(result.current[0].vizConfig).toStrictEqual(STYLED_LINE_CONFIG);
    expect(result.current[0].pendingChatViz).toBeUndefined();
  });

  it("keeps the active chart when provisional SQL column IDs remap to structured IDs before sync", () => {
    const { result } = _renderStateManager();
    const provisionalWeek = "sql:week" as QueryColumn.Id;
    const provisionalCases = "sql:cases" as QueryColumn.Id;
    const structuredWeek = "col:week" as QueryColumn.Id;
    const structuredCases = "col:cases" as QueryColumn.Id;
    const provisionalBindings: QueryResultColumnBindingRegistry = {
      version: 1,
      scopeKey: "scope-1",
      sqlKey: "select week, cases from requests",
      columns: [
        {
          id: provisionalWeek,
          expressionKey: "expr:week",
          sqlExpressionKey: "expr:week",
          name: "week",
          dataType: "date",
        },
        {
          id: provisionalCases,
          expressionKey: "expr:cases",
          sqlExpressionKey: "expr:cases",
          name: "cases",
          dataType: "bigint",
        },
      ],
    };
    const structuredBindings: QueryResultColumnBindingRegistry = {
      version: 1,
      scopeKey: "scope-1",
      sqlKey: "select week, cases from requests where active = true",
      columns: [
        {
          id: structuredWeek,
          expressionKey: "model:week",
          sqlExpressionKey: "expr:week",
          name: "week",
          dataType: "date",
        },
        {
          id: structuredCases,
          expressionKey: "model:cases",
          sqlExpressionKey: "expr:cases",
          name: "cases",
          dataType: "bigint",
        },
      ],
    };

    act(() => {
      result.current[1].setColumnBindings(provisionalBindings);
      result.current[1].setVizConfig({
        ...STYLED_LINE_CONFIG,
        xAxisKey: provisionalWeek,
        series: [{ renderAs: "line", key: provisionalCases }],
      });
    });
    act(() => {
      result.current[1].setRawSql(
        "SELECT week, cases FROM requests WHERE active = true",
      );
      result.current[1].prepareVizForChatQuery(undefined);
    });
    act(() => {
      result.current[1].setColumnBindings(structuredBindings);
      result.current[1].syncVizFromQueryResult([
        { id: structuredWeek, name: "week", dataType: "date" },
        { id: structuredCases, name: "cases", dataType: "bigint" },
      ]);
    });

    expect(result.current[0].vizConfig).toMatchObject({
      vizType: "line",
      xAxisKey: structuredWeek,
      series: [{ key: structuredCases }],
    });
  });

  it("re-hydrates from the new columns when chat requests the same chart type on different columns", () => {
    const { result } = _renderStateManager();

    act(() => {
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
    });
    act(() => {
      result.current[1].setRawSql("SELECT region, total FROM revenue");
      result.current[1].prepareVizForChatQuery("line");
    });
    act(() => {
      result.current[1].syncVizFromQueryResult(REGION_COLUMNS);
    });

    expect(result.current[0].vizConfig).toMatchObject({
      vizType: "line",
      xAxisKey: "region",
      series: [{ key: "total" }],
    });
    expect(result.current[0].pendingChatViz).toBeUndefined();
  });

  it("re-hydrates from the new columns instead of stale memory when chat requests another chart type", () => {
    const { result } = _renderStateManager();
    const staleBar: AvaBarChartVizConfig = {
      vizType: "bar",
      xAxisKey: "week" as QueryColumn.Id,
      series: [{ renderAs: "bar", key: "cases" as QueryColumn.Id }],
      layout: "stack",
      withLegend: false,
    };

    act(() => {
      result.current[1].setVizConfig(staleBar);
      result.current[1].setActiveVizType("table");
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
    });
    act(() => {
      result.current[1].setRawSql("SELECT region, total FROM revenue");
      result.current[1].prepareVizForChatQuery("bar");
    });
    act(() => {
      result.current[1].syncVizFromQueryResult(REGION_COLUMNS);
    });

    expect(result.current[0].vizConfig).toMatchObject({
      vizType: "bar",
      xAxisKey: "region",
      series: [{ key: "total" }],
    });
  });

  it("keeps remembered styling when chat requests a chart type whose columns still match", () => {
    const { result } = _renderStateManager();

    act(() => {
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
      result.current[1].setActiveVizType("table");
    });
    act(() => {
      result.current[1].setRawSql("SELECT week, cases FROM requests");
      result.current[1].prepareVizForChatQuery("line");
    });
    act(() => {
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
    });

    expect(result.current[0].vizConfig).toStrictEqual(STYLED_LINE_CONFIG);
  });

  it("switches straight to table when chat explicitly requests table", () => {
    const { result } = _renderStateManager();

    act(() => {
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
    });
    act(() => {
      result.current[1].setRawSql("SELECT week, cases FROM requests");
      result.current[1].prepareVizForChatQuery("table");
    });

    expect(result.current[0].vizConfig).toStrictEqual({ vizType: "table" });
    expect(result.current[0].vizConfigMemory.line).toStrictEqual(
      STYLED_LINE_CONFIG,
    );
    expect(result.current[0].pendingChatViz).toBeUndefined();
  });

  it("preserves user-owned column IDs on a manual SQL edit instead of resetting to table", () => {
    const { result } = _renderStateManager();

    act(() => {
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
      result.current[1].syncVizFromQueryResult(WEEKLY_COLUMNS);
    });
    // Simulate a chat query that never resolved before the user edited SQL.
    act(() => {
      result.current[1].prepareVizForChatQuery(undefined);
      result.current[1].setRawSql("SELECT record_id, email FROM requests");
    });
    act(() => {
      result.current[1].syncVizFromQueryResult(DUPLICATE_COLUMNS);
    });

    expect(result.current[0].vizConfig).toStrictEqual(STYLED_LINE_CONFIG);
  });

  it("clears pendingChatViz when the chat query fails with an error", () => {
    const { result } = _renderStateManager();

    act(() => {
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
      result.current[1].prepareVizForChatQuery(undefined);
    });
    act(() => {
      result.current[1].setLastQueryError("Catalog error");
    });

    expect(result.current[0].pendingChatViz).toBeUndefined();
  });

  it("clears pendingChatViz on manual chart changes and plugin derived SQL", () => {
    const { result } = _renderStateManager();

    act(() => {
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
      result.current[1].prepareVizForChatQuery(undefined);
      result.current[1].setActiveVizType("bar");
    });
    expect(result.current[0].pendingChatViz).toBeUndefined();

    act(() => {
      result.current[1].prepareVizForChatQuery(undefined);
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
    });
    expect(result.current[0].pendingChatViz).toBeUndefined();

    act(() => {
      result.current[1].prepareVizForChatQuery(undefined);
      result.current[1].applyDerivedColumnsSql("SELECT * FROM (SELECT 1) t");
    });
    expect(result.current[0].pendingChatViz).toBeUndefined();
  });

  it("keeps pendingChatViz intact when background source columns arrive before the chat query settles", () => {
    const { result } = _renderStateManager();
    const { Model, QueryColumn, _createSourceColumn } =
      DataExplorerIdentityTestFixtures;
    const dataset = Model.make("Dataset", {
      id: "ds-1" as Dataset.Id,
      name: "requests",
    }) as Dataset.T;
    const weekCol = QueryColumn.makeFromDatasetColumn(
      _createSourceColumn({ name: "week", dataType: "date" }),
    );

    act(() => {
      result.current[1].setDataSource({ dataSource: dataset });
      result.current[1].setVizConfig(STYLED_LINE_CONFIG);
      result.current[1].setRawSql("SELECT record_id, email FROM requests");
      result.current[1].prepareVizForChatQuery(undefined);
      result.current[1].setSourceColumns({
        sourceKey: Model.getTypedId(dataset),
        status: "ready",
        columns: [weekCol],
      });
    });

    expect(result.current[0].pendingChatViz).toStrictEqual({
      kind: "keepOrTable",
    });

    act(() => {
      result.current[1].syncVizFromQueryResult(DUPLICATE_COLUMNS);
    });
    expect(result.current[0].vizConfig).toStrictEqual({ vizType: "table" });
  });
});
