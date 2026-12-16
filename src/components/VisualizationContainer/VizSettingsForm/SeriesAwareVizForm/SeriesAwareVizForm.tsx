import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { vizSettingGroupLabel } from "$/copy/vizSettingGroupLabel";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { SettingsColumns } from "@/components/SettingsColumns/SettingsColumns";
import { SeriesAwareAxisGroup } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesAwareAxisGroup";
import { SeriesAwareSeriesGroup } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesAwareSeriesGroup";
import { useSeriesAwareVizActions } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/useSeriesAwareVizActions";
import { useChartSettingGroups } from "@/components/VisualizationContainer/VizSettingsForm/useChartSettingGroups";
import { useUpdateSettingPath } from "@/components/VisualizationContainer/VizSettingsForm/useUpdateSettingPath";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { VizSettingGroup } from "$/models/vizs/VizSettingDescriptors.types";
import type {
  SettingsColumnGroup,
  SettingsColumnsLayout,
} from "@/components/SettingsColumns/SettingsColumns";
import type {
  HostConfig,
  RadarHostConfig,
  XYHostConfig,
} from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/useSeriesAwareVizActions";
import type { ReactNode } from "react";

export type { HostConfig } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/useSeriesAwareVizActions";

type Props<TConfig extends HostConfig> = {
  fields: readonly QueryResult.ColumnWithId[];
  config: TConfig;
  onConfigChange: (nextConfig: TConfig) => void;

  /** How the setting groups are arranged. Defaults to a vertical stack. */
  layout?: SettingsColumnsLayout;
};

function useSeriesAwareFormState<TConfig extends HostConfig>({
  fields,
  config,
  onConfigChange,
}: Pick<Props<TConfig>, "fields" | "config" | "onConfigChange">) {
  const isRadar = config.vizType === "radar";
  const chartDescriptors = AvaVizConfigs.getDescriptors(config.vizType).chart;
  const updateChartPath = useUpdateSettingPath({ config, onConfigChange });
  const actions = useSeriesAwareVizActions({
    fields,
    config,
    isRadar,
    onConfigChange,
  });
  const axisKeyValue: string | undefined = isRadar
    ? (config as RadarHostConfig).nameKey
    : (config as XYHostConfig).xAxisKey;
  const axisGroup: VizSettingGroup = isRadar ? "Category axis" : "X axis";
  const axisLegend = vizSettingGroupLabel(axisGroup);
  const axisGroupDescriptors = chartDescriptors.filter(
    propEq("group", axisGroup),
  );
  const otherChartSettingGroups = useChartSettingGroups({
    descriptors: chartDescriptors,
    config,
    onSettingChange: updateChartPath,
    excludeGroup: axisGroup,
  });
  return {
    isRadar,
    updateChartPath,
    actions,
    axisKeyValue,
    axisLegend,
    axisGroupDescriptors,
    otherChartSettingGroups,
  };
}

/**
 * Builds the Series group first, followed by the axis group (X axis or
 * Category axis), followed by one group per chart-level descriptor group.
 */
export function SeriesAwareVizForm<TConfig extends HostConfig>(
  props: Props<TConfig>,
): ReactNode {
  const { fields, config, layout = "stacked" } = props;
  const { t } = useLingui();
  const state = useSeriesAwareFormState(props);

  const groups: SettingsColumnGroup[] = [
    {
      id: "series",
      title: t`Series`,
      content: (
        <SeriesAwareSeriesGroup
          fields={fields}
          numericFields={state.actions.numericFields}
          series={config.series}
          hostVizType={config.vizType}
          isRadar={state.isRadar}
          axisKeyValue={state.axisKeyValue}
          onAddSeries={state.actions.addSeries}
          onUpdateSeriesAt={state.actions.updateSeriesAt}
          onRemoveSeriesAt={state.actions.removeSeriesAt}
        />
      ),
    },
    {
      id: "axis",
      title: state.axisLegend,
      content: (
        <SeriesAwareAxisGroup
          axisLegend={state.axisLegend}
          axisKeyValue={state.axisKeyValue}
          fields={fields}
          config={config}
          axisGroupDescriptors={state.axisGroupDescriptors}
          onUpdateAxisKey={state.actions.updateAxisKey}
          onUpdateChartPath={state.updateChartPath}
        />
      ),
    },
    ...state.otherChartSettingGroups,
  ];

  return <SettingsColumns groups={groups} layout={layout} />;
}
