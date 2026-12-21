import { pickProps } from "@avandar/utils";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { makeProjectionDescriptorsFromStructuredQuery } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromStructuredQuery/makeProjectionDescriptorsFromStructuredQuery";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { sqlToStructuredQuery } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlToStructuredQuery";
import { DataExplorerIdentityTestFixtures } from "./DataExplorerIdentityTestFixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";

const { Model, act, it, expect, _createSourceColumn, _renderStateManager } =
  DataExplorerIdentityTestFixtures;
const DATASET = Model.make("Dataset", {
  id: "sales",
  name: "sales",
}) as Dataset.T;
const COLUMNS = [
  _createSourceColumn({ name: "quarter", dataType: "varchar" }),
  _createSourceColumn({ name: "revenue", dataType: "double" }),
];
const SIMPLE_SQL = 'SELECT "quarter", "revenue" FROM "sales"';
const CTE_SQL = `WITH totals AS (${SIMPLE_SQL}) SELECT quarter, revenue FROM totals`;

type StateHook = ReturnType<typeof _renderStateManager>["result"];

function _applyAnswer({
  result,
  sql,
  chart,
}: {
  result: StateHook;
  sql: string;
  chart?: "bar" | "line";
}): void {
  const mapping = sqlToStructuredQuery({
    sql,
    datasets: [{ dataset: DATASET, columns: COLUMNS }],
  });
  act(() => {
    const dispatch = result.current[1];
    dispatch.setRawSql(sql);
    dispatch.applySqlMapping(mapping);
    dispatch.applyChatQueryViz(chart);
  });
}

function _bindResult(result: StateHook): readonly QueryResult.ColumnWithId[] {
  const [{ rawSql, query, columnBindings, isStructuredQueryInSync }, dispatch] =
    result.current;
  const sql = rawSql ?? "";
  const columns = COLUMNS.map(pickProps(["name", "dataType"]));
  const schema = reconcileQueryResultColumnBindings({
    scopeKey: "explorer",
    sqlKey: sql,
    columns,
    previous: columnBindings,
    projections: isStructuredQueryInSync
      ? makeProjectionDescriptorsFromStructuredQuery(query)
      : makeProjectionDescriptorsFromSql({ sql, columns }),
  });
  act(() => {
    dispatch.setColumnBindings(schema.registry);
    dispatch.syncVizFromQueryResult(schema.columns);
  });
  return schema.columns;
}

it.each([SIMPLE_SQL, CTE_SQL])(
  "keeps the styled chart on a filtered answer to %s",
  (sql) => {
    const { result } = _renderStateManager();
    _applyAnswer({ result, sql, chart: "bar" });
    const first = _bindResult(result);
    act(() => {
      result.current[1].setVizConfig({
        vizType: "bar",
        xAxisKey: first[0]!.id,
        series: [{ renderAs: "bar", key: first[1]!.id, label: "Sales" }],
        layout: "stack",
        withLegend: false,
      });
    });

    _applyAnswer({ result, sql: `${sql} WHERE "revenue" > 20` });
    const filtered = _bindResult(result);
    expect(result.current[0].vizConfig).toMatchObject({
      vizType: "bar",
      xAxisKey: filtered[0]!.id,
      series: [{ key: filtered[1]!.id, label: "Sales" }],
      layout: "stack",
      withLegend: false,
    });
  },
);

it("binds the line chart picked during a chat filter to the new result", () => {
  const { result } = _renderStateManager();
  _applyAnswer({ result, sql: CTE_SQL, chart: "bar" });
  const original = _bindResult(result);
  _applyAnswer({ result, sql: `${CTE_SQL} WHERE revenue > 20` });
  act(() => {
    result.current[1].setActiveVizType("line");
  });
  const filtered = _bindResult(result);
  expect(filtered[0]!.id).not.toBe(original[0]!.id);
  expect(result.current[0].vizConfig).toMatchObject({
    vizType: "line",
    xAxisKey: filtered[0]!.id,
    series: [{ key: filtered[1]!.id }],
  });
  expect(result.current[0].vizConfigMemory.bar?.xAxisKey).toBe(filtered[0]!.id);
});

it("keeps manual series edits bound while a chat filter is running", () => {
  const { result } = _renderStateManager();
  _applyAnswer({ result, sql: CTE_SQL, chart: "bar" });
  const original = _bindResult(result);
  _applyAnswer({ result, sql: `${CTE_SQL} LIMIT 2` });
  act(() => {
    result.current[1].setVizConfig({
      vizType: "bar",
      xAxisKey: original[0]!.id,
      series: [{ renderAs: "bar", key: original[1]!.id, label: "Custom" }],
      layout: "stack",
      withLegend: false,
    });
  });
  const filtered = _bindResult(result);
  expect(result.current[0].vizConfig).toMatchObject({
    xAxisKey: filtered[0]!.id,
    series: [{ key: filtered[1]!.id, label: "Custom" }],
  });
});

it("does not bind a different calculation to an old chart by alias alone", () => {
  const { result } = _renderStateManager();
  _applyAnswer({ result, sql: CTE_SQL, chart: "bar" });
  _bindResult(result);
  _applyAnswer({
    result,
    sql: CTE_SQL.replace("quarter, revenue", "quarter, revenue * 2 AS revenue"),
  });
  _bindResult(result);
  expect(result.current[0].vizConfig.vizType).toBe("table");
});

it("keeps the chat SQL when the manual form refreshes its catalog before the result", () => {
  const { result } = _renderStateManager();
  const sql = `${SIMPLE_SQL} LIMIT 5`;
  act(() => {
    result.current[1].setVizConfig(
      DataExplorerIdentityTestFixtures._STYLED_BAR_CONFIG,
    );
  });
  _applyAnswer({ result, sql });
  const [state, dispatch] = result.current;
  expect(state.isStructuredQueryInSync).toBe(true);
  act(() => {
    dispatch.setSourceColumns({
      sourceKey: Model.getTypedId(DATASET),
      status: "ready",
      columns: state.query.sourceColumns ?? [],
    });
  });
  expect(result.current[0].rawSql).toBe(sql);
  _bindResult(result);
  expect(result.current[0].vizConfig.vizType).toBe("table");
});

it("keeps the chart when a manual query builder edit follows a chat answer", () => {
  const { result } = _renderStateManager();
  act(() => {
    result.current[1].setVizConfig(
      DataExplorerIdentityTestFixtures._STYLED_BAR_CONFIG,
    );
  });
  _applyAnswer({ result, sql: SIMPLE_SQL });
  act(() => {
    result.current[1].setLimit(3);
  });
  _bindResult(result);
  expect(result.current[0].vizConfig).toEqual(
    DataExplorerIdentityTestFixtures._STYLED_BAR_CONFIG,
  );
});

it.each([
  {
    original:
      "SELECT quarter, (SELECT revenue FROM sales ORDER BY revenue DESC LIMIT 1) AS revenue FROM sales",
    changed:
      "SELECT quarter, (SELECT revenue FROM sales ORDER BY revenue ASC LIMIT 1) AS revenue FROM sales",
  },
  {
    original:
      "WITH totals AS (SELECT quarter, revenue FROM sales WHERE revenue > 0) SELECT * FROM totals",
    changed:
      "WITH totals AS (SELECT quarter, revenue FROM sales WHERE revenue < 0) SELECT * FROM totals",
  },
])(
  "does not keep the chart after a nested calculation changes in $original",
  ({ original, changed }) => {
    const { result } = _renderStateManager();
    _applyAnswer({ result, sql: original, chart: "bar" });
    _bindResult(result);
    expect(result.current[0].vizConfig.vizType).toBe("bar");
    _applyAnswer({ result, sql: changed });
    _bindResult(result);
    expect(result.current[0].vizConfig.vizType).toBe("table");
  },
);

it("restores a remembered bar chart on the columns of a filtered line chart", () => {
  const { result } = _renderStateManager();
  _applyAnswer({ result, sql: SIMPLE_SQL, chart: "bar" });
  _bindResult(result);
  _applyAnswer({ result, sql: `${SIMPLE_SQL} LIMIT 5`, chart: "line" });
  const filtered = _bindResult(result);
  expect(result.current[0].vizConfig.vizType).toBe("line");
  act(() => {
    result.current[1].setActiveVizType("bar");
  });
  expect(result.current[0].vizConfig).toMatchObject({
    vizType: "bar",
    xAxisKey: filtered[0]!.id,
    series: [{ key: filtered[1]!.id }],
  });
});

it("keeps both chart memories bound when a table answer is filtered", () => {
  const { result } = _renderStateManager();
  _applyAnswer({ result, sql: CTE_SQL, chart: "bar" });
  const first = _bindResult(result);
  const plugin = {
    vizType: "plugin",
    pluginId: "sales",
    pluginVizId: "ranking",
    columnSettings: { value: first[1]!.id },
    settings: { count: 10 },
  } as const;
  act(() => {
    result.current[1].setActiveVizType(plugin);
    result.current[1].setActiveVizType("table");
  });
  _applyAnswer({ result, sql: `${CTE_SQL} LIMIT 5` });
  const filtered = _bindResult(result);
  expect(result.current[0].vizConfig.vizType).toBe("table");
  act(() => {
    result.current[1].setActiveVizType({ ...plugin, columnSettings: {} });
  });
  expect(result.current[0].vizConfig).toMatchObject({
    columnSettings: { value: filtered[1]!.id },
    settings: { count: 10 },
  });
  act(() => {
    result.current[1].setActiveVizType("bar");
  });
  expect(result.current[0].vizConfig).toMatchObject({
    xAxisKey: filtered[0]!.id,
    series: [{ key: filtered[1]!.id }],
  });
});
