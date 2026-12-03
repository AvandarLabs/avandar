import { match, P } from "ts-pattern";
import { PluginVizSettingsForm } from "@/components/VisualizationContainer/VizSettingsForm/PluginVizSettingsForm/PluginVizSettingsForm";
import { SeriesAwareVizForm } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesAwareVizForm";
import { CustomChartSettingsForm } from "@/components/VisualizationContainer/VizSettingsForm/VizSettingsFormBody/CustomChartSettingsForm";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.types";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";
import type { UnknownDataFrame } from "@avandar/utils";

type ChartVizConfig = Exclude<AvaVizConfig, { vizType: "table" }>;

type Props = {
  columns: readonly QueryResult.ColumnWithId[];
  data: UnknownDataFrame;
  vizConfig: ChartVizConfig;
  layout: SettingsColumnsLayout;
  onVizConfigChange: (vizConfig: AvaVizConfig) => void;
};

/**
 * Dispatches non-table visualization configs to their chart or plugin settings
 * subform inside `VizSettingsFormBody`.
 */
export function ChartVizSettingsForm({
  columns,
  data,
  vizConfig,
  layout,
  onVizConfigChange,
}: Readonly<Props>): JSX.Element {
  const shared = {
    fields: columns,
    layout,
    onConfigChange: onVizConfigChange,
  };
  return match(vizConfig)
    .with({ vizType: P.union("bar", "line", "area", "radar") }, (config) => {
      return <SeriesAwareVizForm {...shared} config={config} />;
    })
    .with(
      { vizType: P.union("scatter", "pie", "funnel", "bubble") },
      (config) => {
        return (
          <CustomChartSettingsForm
            columns={columns}
            data={data}
            vizConfig={config}
            layout={layout}
            onVizConfigChange={onVizConfigChange}
          />
        );
      },
    )
    .with({ vizType: "plugin" }, (config) => {
      return <PluginVizSettingsForm {...shared} config={config} />;
    })
    .exhaustive();
}
