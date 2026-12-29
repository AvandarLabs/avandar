import { QueryClient } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { screen } from "@/test-utils";
import { upgradeAvaPageData } from "../../../../utils/upgradeAvaPageData";
import { useDataVizPBlockConfig } from "../../useDataVizPBlockConfig";
import { createDataVizTestWrapper } from "./createDataVizTestWrapper";
import { DataVizPBlockTestFixtures } from "./DataVizPBlockTestFixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Props } from "../DataVizPBlock";

const { useDataQueryMock } = vi.hoisted<{
  useDataQueryMock: ReturnType<typeof vi.fn>;
}>(() => {
  return {
    useDataQueryMock: vi.fn(() => {
      return [
        {
          id: "query-result-1",
          numRows: 3,
          columns: [
            { name: "category", dataType: "varchar" },
            { name: "value", dataType: "double" },
            { name: "score", dataType: "double" },
          ],
          data: [
            { category: "Alpha", value: 10, score: 1 },
            { category: "Beta", value: 20, score: 2 },
            { category: "Gamma", value: 30, score: 3 },
          ],
        },
        false,
        { isError: false, error: null },
      ];
    }),
  };
});

vi.mock("@/views/DataExplorerApp/useDataQuery/useDataQuery", () => {
  return { useDataQuery: useDataQueryMock };
});

vi.mock(
  "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/useDataVizColumnBindings/useDataVizColumnBindings",
  () => {
    return {
      useDataVizColumnBindings: () => {
        return {
          status: "ready",
          schema: reconcileQueryResultColumnBindings({
            scopeKey: "chart",
            sqlKey: "SELECT * FROM foo",
            columns: [
              { name: "category", dataType: "varchar" },
              { name: "value", dataType: "double" },
              { name: "score", dataType: "double" },
            ],
            projections: [],
            previous: undefined,
          }),
          error: undefined,
        };
      },
    };
  },
);

vi.mock(
  "@/components/VisualizationContainer/VisualizationContainer",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/components/VisualizationContainer/VisualizationContainer")
      >();
    return {
      VisualizationContainer: (
        props: Parameters<typeof actual.VisualizationContainer>[0],
      ) => {
        return (
          <div
            data-testid="visualization-container"
            data-viz-type={props.vizConfig.vizType}
            data-columns={props.columns
              .map((column) => {
                return column.name;
              })
              .join(",")}
          />
        );
      },
    };
  },
);

const { TEST_DASHBOARD_ID, TEST_WORKSPACE_ID, renderBlock } =
  DataVizPBlockTestFixtures;

it("converts the migrated top-level type picker and restores unresolved legacy styles on return", async () => {
  const original = {
    id: "chart",
    vizType: "line",
    nlQuery: { prompt: "Sales", rawSql: "SELECT * FROM foo", generations: [] },
    vizConfig: {
      vizType: "line",
      xAxisKey: "category",
      withLegend: true,
      series: [
        {
          renderAs: "line",
          key: "value",
          label: "Revenue",
          color: "#123456",
          strokeWidth: 4,
        },
        {
          renderAs: "line",
          key: "missing",
          label: "Missing",
          color: "#654321",
          strokeWidth: 3,
        },
      ],
    },
    localFilters: [],
    globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
  };
  const upgraded = upgradeAvaPageData({
    root: { props: { schemaVersion: 4, title: "Legacy chart" } },
    content: [{ type: "DataViz", props: original }],
  });
  const props = upgraded.content[0]!.props as Props & { id: string };
  const client = new QueryClient();
  const { result } = renderHook(
    () => {
      return useDataVizPBlockConfig({
        dashboardTitle: "Saved",
        workspaceId: TEST_WORKSPACE_ID as Workspace.Id,
        dashboardId: TEST_DASHBOARD_ID as Dashboard.Id,
      });
    },
    { wrapper: createDataVizTestWrapper(client) },
  );
  const resolveData = result.current.resolveData!;
  const load = await resolveData(
    { type: "DataViz", props } as Parameters<typeof resolveData>[0],
    { changed: { vizType: true }, trigger: "load" } as Parameters<
      typeof resolveData
    >[1],
  );
  expect(load.props).toEqual(props);
  const switched = await resolveData(
    { type: "DataViz", props: { ...props, vizType: "bar" } } as Parameters<
      typeof resolveData
    >[0],
    { changed: { vizType: true }, trigger: "replace" } as Parameters<
      typeof resolveData
    >[1],
  );
  expect(switched.props).toMatchObject({
    columnBindingVersion: 0,
    vizType: "bar",
    vizConfig: {
      vizType: "bar",
      series: [
        { key: "value", label: "Revenue", color: "#123456" },
        { key: "missing", label: "Missing", color: "#654321" },
      ],
    },
  });
  const barProps = switched.props as Props & { id: string };
  renderBlock({
    prompt: barProps.nlQuery.prompt,
    rawSql: barProps.nlQuery.rawSql,
    vizType: barProps.vizType,
    vizConfig: barProps.vizConfig,
  });
  expect(screen.getByTestId("visualization-container")).toHaveAttribute(
    "data-viz-type",
    "bar",
  );
  const restored = await resolveData(
    { type: "DataViz", props: { ...barProps, vizType: "line" } } as Parameters<
      typeof resolveData
    >[0],
    { changed: { vizType: true }, trigger: "replace" } as Parameters<
      typeof resolveData
    >[1],
  );
  expect(restored.props).toMatchObject({
    columnBindingVersion: 0,
    vizConfig: original.vizConfig,
  });
});
