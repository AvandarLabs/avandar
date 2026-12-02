import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { TestProviders, renderHook, screen } from "@/test-utils";
import { DataExplorerApp } from "@/views/DataExplorerApp/DataExplorerApp";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DataExplorerUrlSearch } from "@/views/DataExplorerApp/DataExplorerUrlState";
import type { ReactNode } from "react";

export type BarChartProps = { xAxisKey: string; series: readonly unknown[] };

export const STYLED_REVENUE_SERIES = {
  renderAs: "line",
  label: "Revenue trend",
  color: "#123456",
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
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(
    () => {
      return DataExplorerStateManager.useContext();
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <TestProviders>
            <QueryClientProvider client={queryClient}>
              <ChatPanelStateManager.Provider>
                <DataExplorerStateManager.Provider>
                  {children}
                  <DataExplorerApp
                    urlSearch={urlSearch}
                    navigate={({ search }) => {
                      onNavigate(search);
                    }}
                  />
                </DataExplorerStateManager.Provider>
              </ChatPanelStateManager.Provider>
            </QueryClientProvider>
          </TestProviders>
        );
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
