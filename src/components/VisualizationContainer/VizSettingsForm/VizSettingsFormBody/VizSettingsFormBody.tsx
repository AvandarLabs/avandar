import { ChartVizSettingsForm } from "@/components/VisualizationContainer/VizSettingsForm/VizSettingsFormBody/ChartVizSettingsForm";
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
export function VizSettingsFormBody({
  columns,
  data,
  vizConfig,
  onVizConfigChange,
  layout = "stacked",
}: Readonly<Props>): JSX.Element | null {
  if (vizConfig.vizType === "table") {
    return null;
  }

  return (
    <ChartVizSettingsForm
      columns={columns}
      data={data}
      vizConfig={vizConfig}
      layout={layout}
      onVizConfigChange={onVizConfigChange}
    />
  );
}
