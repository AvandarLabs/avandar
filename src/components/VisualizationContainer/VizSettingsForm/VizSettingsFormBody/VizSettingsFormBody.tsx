import { match, P } from "ts-pattern";
import { PluginVizSettingsForm } from "@/components/VisualizationContainer/VizSettingsForm/PluginVizSettingsForm/PluginVizSettingsForm";
import { SeriesAwareVizForm } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesAwareVizForm";
import { CustomChartSettingsForm } from "@/components/VisualizationContainer/VizSettingsForm/VizSettingsFormBody/CustomChartSettingsForm";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.types";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";
import type { UnknownDataFrame } from "@avandar/utils";

type Props = {
  columns: readonly QueryResult.ColumnWithId[];
  data: UnknownDataFrame;

  /** Current visualization config. */
  vizConfig: AvaVizConfig;

  /** Called when the user edits any control inside a per-type subform. */
  onVizConfigChange: (vizConfig: AvaVizConfig) => void;

  /**
   * How each subform arranges its setting groups. Defaults to a vertical
   * stack, which suits narrow hosts like the dashboard settings panel.
   */
  layout?: SettingsColumnsLayout;
};

/**
 * Renders the settings subform for an `AvaVizConfig`'s viz type, without the
 * viz type selector, so any place that edits a chart's settings can pair it
 * with its own viz type picker, for example the Data Explorer drawer's
 * visualization tab or the dashboard editor's chart settings field.
 *
 * Bar, line, area, and radar share the descriptor-driven
 * `SeriesAwareVizForm`. Pie, funnel, scatter, and bubble have their own forms.
 * Plugin charts use `PluginVizSettingsForm`, drawn from their manifest.
 * Table configs render no subform.
 */
export function VizSettingsFormBody(props: Props): JSX.Element | null {
  const {
    columns,
    data,
    vizConfig,
    onVizConfigChange,
    layout = "stacked",
  } = props;
  return match(vizConfig)
    .with({ vizType: "table" }, () => {
      return null;
    })
    .with({ vizType: P.union("bar", "line", "area", "radar") }, (config) => {
      return (
        <SeriesAwareVizForm
          fields={columns}
          config={config}
          layout={layout}
          onConfigChange={onVizConfigChange}
        />
      );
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
      return (
        <PluginVizSettingsForm
          fields={columns}
          config={config}
          layout={layout}
          onConfigChange={onVizConfigChange}
        />
      );
    })
    .exhaustive();
}
