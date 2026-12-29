import { useLingui } from "@lingui/react/macro";
import { SettingsColumns } from "@/components/SettingsColumns/SettingsColumns";
import { NameValueSeriesFields } from "@/components/VisualizationContainer/VizSettingsForm/NameValueSeriesFields";
import { PieChartSettingsFields } from "@/components/VisualizationContainer/VizSettingsForm/PieChartForm/PieChartSettingsFields";
import { SliceColorFields } from "@/components/VisualizationContainer/VizSettingsForm/SliceColorFields";
import { useSliceNames } from "@/components/VisualizationContainer/VizSettingsForm/useSliceNames";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaPieChartVizConfig } from "$/models/vizs/AvaPieChartVizConfig/AvaPieChartVizConfig.types";
import type {
  SettingsColumnGroup,
  SettingsColumnsLayout,
} from "@/components/SettingsColumns/SettingsColumns";
import type { UnknownDataFrame } from "@avandar/utils";

type Props = {
  fields: readonly QueryResult.ColumnWithId[];
  config: AvaPieChartVizConfig;
  data: UnknownDataFrame;
  onConfigChange: (newConfig: AvaPieChartVizConfig) => void;

  /** How the setting groups are arranged. Defaults to a vertical stack. */
  layout?: SettingsColumnsLayout;
};

/**
 * Settings form for the pie chart. Series-equivalent (name + value) goes
 * first, then chart-level toggles, then per-slice color overrides. Each
 * group is wrapped in a Mantine `<Fieldset>` so the form matches the
 * series-aware viz forms visually.
 */
export function PieChartForm(props: Props): JSX.Element {
  const { fields, config, data, onConfigChange, layout = "stacked" } = props;
  const { t } = useLingui();
  const sliceNames = useSliceNames(data, config.nameKey, fields);
  const patch = (update: Partial<AvaPieChartVizConfig>): void => {
    onConfigChange({ ...config, ...update });
  };
  const seriesContent = (
    <NameValueSeriesFields
      fields={fields}
      nameKey={config.nameKey}
      valueKey={config.valueKey}
      onPatch={patch}
    />
  );
  const settingsContent = (
    <PieChartSettingsFields config={config} onConfigChange={onConfigChange} />
  );
  const groups: SettingsColumnGroup[] = [
    { id: "series", title: t`Series`, content: seriesContent },
    {
      id: "chart-settings",
      title: t`Chart settings`,
      content: settingsContent,
    },
  ];
  if (sliceNames.length > 0) {
    groups.push({
      id: "slice-colors",
      title: t`Slice colors`,
      content: (
        <SliceColorFields
          sliceNames={sliceNames}
          seriesColors={config.seriesColors}
          onSeriesColorsChange={(seriesColors) => {
            patch({ seriesColors });
          }}
        />
      ),
    });
  }
  return <SettingsColumns groups={groups} layout={layout} />;
}
