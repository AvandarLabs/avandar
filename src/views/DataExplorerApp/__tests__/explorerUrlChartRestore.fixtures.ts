import { Model } from "@avandar/models";
import { createElement } from "react";
import { renderHook, screen } from "@/test-utils";
import { ExplorerSessionTestWrapper } from "@/views/DataExplorerApp/__tests__/ExplorerSessionTestWrapper";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DataExplorerUrlSearch } from "@/views/DataExplorerApp/DataExplorerUrlState";
import type { ReactNode } from "react";

/** Shape serialized by the mocked BarChart component in URL restore tests. */
export type BarChartProps = { xAxisKey: string; series: readonly unknown[] };

/** Custom styling for the revenue series in styled bar chart fixtures. */
export const STYLED_REVENUE_SERIES = {
  /** Render as used by the data explorer app test assertions. */
  renderAs: "line",
  /** Label used by the data explorer app test assertions. */
  label: "Revenue trend",
  /** Color used by the data explorer app test assertions. */
  color: "#123456",
  /** Stroke width used by the data explorer app test assertions. */
  strokeWidth: 4,
} as const;

/**
 * A link to a styled bar chart, keyed by `QueryResult` column name as the app
 * writes it.
 */
export const STYLED_CHART_URL: DataExplorerUrlSearch = {
  sql: 'select "quarter", "revenue" from "sales"',
  vc: JSON.stringify({
    vizType: "bar",
    layout: "group",
    withLegend: true,
    xAxisKey: "quarter",
    series: [{ key: "revenue", ...STYLED_REVENUE_SERIES }],
  }),
};

/** A link to an epicurve, keyed by `QueryResult` column name. */
export const PLUGIN_CHART_URL: DataExplorerUrlSearch = {
  sql: 'select "quarter", "revenue" from "sales"',
  vc: JSON.stringify({
    vizType: "plugin",
    pluginId: "avandar.epidemiology",
    pluginVizId: "epicurve",
    columnSettings: { dateColumn: "quarter" },
    settings: { interval: "epiWeek" },
  }),
};

/** A link whose plugin chart config names no plugin. */
export const INVALID_PLUGIN_CHART_URL: DataExplorerUrlSearch = {
  sql: 'select "quarter", "revenue" from "sales"',
  vc: JSON.stringify({
    vizType: "plugin",
    pluginId: "",
    pluginVizId: "epicurve",
    columnSettings: {},
    settings: {},
  }),
};

/** Builds a DatasetColumn fixture for URL chart restore integration tests. */
export function createSourceColumn({
  name,
  dataType,
}: {
  name: string;
  dataType: AvaDataType.T;
}): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: `dc_${name}` as DatasetColumn.Id,
    datasetId: "sales",
    name,
    originalName: name,
    dataType,
    columnIdx: 0,
  }) as DatasetColumn.T;
}

/** Mounts one Explorer session, as a browser tab does on load. */
export function renderExplorerSession({
  urlSearch,
  onNavigate,
}: {
  urlSearch: DataExplorerUrlSearch;
  onNavigate: (search: DataExplorerUrlSearch) => void;
}): ReturnType<
  typeof renderHook<
    ReturnType<typeof DataExplorerStateManager.useContext>,
    unknown
  >
> {
  return renderHook(
    () => {
      return DataExplorerStateManager.useContext();
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return createElement(ExplorerSessionTestWrapper, {
          urlSearch,
          onNavigate,
          children,
        });
      },
    },
  );
}

/** Reads the mocked BarChart output rendered on screen. */
export async function getRenderedBarChart(): Promise<BarChartProps> {
  const chart = await screen.findByTestId("bar-chart");
  return JSON.parse(chart.textContent ?? "{}") as BarChartProps;
}

/** Reads the mocked PluginVizRenderer config rendered on screen. */
export function getRenderedPluginVizConfig(): unknown {
  return JSON.parse(screen.getByTestId("plugin-viz").textContent ?? "{}");
}
