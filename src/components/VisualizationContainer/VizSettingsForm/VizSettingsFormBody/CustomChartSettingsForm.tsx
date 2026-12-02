import { BubbleChartForm } from "@/components/VisualizationContainer/VizSettingsForm/BubbleChartForm/BubbleChartForm";
import { FunnelChartForm } from "@/components/VisualizationContainer/VizSettingsForm/FunnelChartForm/FunnelChartForm";
import { PieChartForm } from "@/components/VisualizationContainer/VizSettingsForm/PieChartForm/PieChartForm";
import { ScatterChartForm } from "@/components/VisualizationContainer/VizSettingsForm/ScatterChartForm/ScatterChartForm";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.types";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";
import type { UnknownDataFrame } from "@avandar/utils";

type CustomFormVizConfig = Extract<
  AvaVizConfig,
  { vizType: "scatter" | "pie" | "funnel" | "bubble" }
>;

type Props = {
  columns: readonly QueryResult.ColumnWithId[];
  data: UnknownDataFrame;
  vizConfig: CustomFormVizConfig;
  layout: SettingsColumnsLayout;
  onVizConfigChange: (vizConfig: AvaVizConfig) => void;
};

/** Renders the settings subform for scatter, pie, funnel, and bubble. */
export function CustomChartSettingsForm(props: Readonly<Props>): JSX.Element {
  const { columns, data, vizConfig, layout, onVizConfigChange } = props;
  const shared = { fields: columns, layout };
  const merge = <TConfig extends CustomFormVizConfig>(base: TConfig) => {
    return (newConfig: TConfig): void => {
      onVizConfigChange({ ...base, ...newConfig });
    };
  };
  switch (vizConfig.vizType) {
    case "scatter":
      return (
        <ScatterChartForm
          {...shared}
          config={vizConfig}
          onConfigChange={merge(vizConfig)}
        />
      );
    case "pie":
      return (
        <PieChartForm
          {...shared}
          config={vizConfig}
          data={data}
          onConfigChange={merge(vizConfig)}
        />
      );
    case "funnel":
      return (
        <FunnelChartForm
          {...shared}
          config={vizConfig}
          data={data}
          onConfigChange={merge(vizConfig)}
        />
      );
    case "bubble":
      return (
        <BubbleChartForm
          {...shared}
          config={vizConfig}
          onConfigChange={merge(vizConfig)}
        />
      );
  }
}
