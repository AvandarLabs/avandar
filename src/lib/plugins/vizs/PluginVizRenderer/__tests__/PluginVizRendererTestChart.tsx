import { QueryClientProvider } from "@tanstack/react-query";
import {
  COLUMNS,
  DATA,
} from "@/lib/plugins/vizs/PluginVizRenderer/__tests__/PluginVizRenderer.fixtures";
import { PluginVizRenderer } from "@/lib/plugins/vizs/PluginVizRenderer/PluginVizRenderer";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { UnknownDataFrame } from "@avandar/utils";
import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

/** Props for rendering `PluginVizRenderer` with default test data in suites. */
export type PluginVizRendererTestChartProps = {
  queryClient: QueryClient;
  vizConfig: AvaVizConfig.Plugin;
  columns?: readonly QueryResult.ColumnWithId[];
  data?: UnknownDataFrame;
  isTruncated?: boolean;
};

/** Test wrapper supplying `QueryClientProvider` and default chart data. */
export function PluginVizRendererTestChart({
  queryClient,
  vizConfig,
  columns = COLUMNS,
  data = DATA,
  isTruncated,
}: Readonly<PluginVizRendererTestChartProps>): ReactNode {
  return (
    <QueryClientProvider client={queryClient}>
      <PluginVizRenderer
        columns={columns}
        data={data}
        vizConfig={vizConfig}
        isTruncated={isTruncated}
      />
    </QueryClientProvider>
  );
}
