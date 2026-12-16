import { isDefined } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { SettingsColumns } from "@/components/SettingsColumns/SettingsColumns";
import { NameValueSeriesFields } from "@/components/VisualizationContainer/VizSettingsForm/NameValueSeriesFields";
import { SliceColorFields } from "@/components/VisualizationContainer/VizSettingsForm/SliceColorFields";
import { useSliceNames } from "@/components/VisualizationContainer/VizSettingsForm/useSliceNames";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaFunnelChartVizConfig } from "$/models/vizs/AvaFunnelChartVizConfig/AvaFunnelChartVizConfig.types";
import type {
  SettingsColumnGroup,
  SettingsColumnsLayout,
} from "@/components/SettingsColumns/SettingsColumns";
import type { UnknownDataFrame } from "@avandar/utils";

type Props = {
  fields: readonly QueryResult.ColumnWithId[];
  config: AvaFunnelChartVizConfig;
  data: UnknownDataFrame;
  onConfigChange: (newConfig: AvaFunnelChartVizConfig) => void;

  /** How the setting groups are arranged. Defaults to a vertical stack. */
  layout?: SettingsColumnsLayout;
};

/**
 * Settings form for the funnel chart. Series-equivalent (name + value)
 * goes first, then per-slice color overrides. Mirrors the pie chart
 * layout.
 */
export function FunnelChartForm({
  fields,
  config,
  data,
  onConfigChange,
  layout = "stacked",
}: Props): JSX.Element {
  const { t } = useLingui();
  const sliceNames = useSliceNames(data, config.nameKey, fields);

  const groups: SettingsColumnGroup[] = [
    {
      id: "series",
      title: t`Series`,
      content: (
        <NameValueSeriesFields
          fields={fields}
          nameKey={config.nameKey}
          valueKey={config.valueKey}
          onPatch={(patch) => {
            onConfigChange({ ...config, ...patch });
          }}
        />
      ),
    },
    sliceNames.length > 0
      ? {
          id: "slice-colors",
          title: t`Slice colors`,
          content: (
            <SliceColorFields
              sliceNames={sliceNames}
              seriesColors={config.seriesColors}
              onSeriesColorsChange={(nextSeriesColors) => {
                onConfigChange({ ...config, seriesColors: nextSeriesColors });
              }}
            />
          ),
        }
      : undefined,
  ].filter(isDefined);

  return <SettingsColumns groups={groups} layout={layout} />;
}
