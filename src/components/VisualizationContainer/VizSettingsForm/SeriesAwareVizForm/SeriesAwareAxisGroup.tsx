import { Stack } from "@mantine/core";
import { vizSettingControlLabel } from "$/copy/vizSettingControlLabel/vizSettingControlLabel";
import { Control } from "@/components/VisualizationContainer/VizSettingsForm/Control/Control";
import { readSetting } from "@/components/VisualizationContainer/VizSettingsForm/readSetting";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AnyChartSettingDescriptor } from "$/models/vizs/VizSettingDescriptors.types";
import type { HostConfig } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/useSeriesAwareVizActions";
import type { ReactNode } from "react";

type Props = {
  axisLegend: string;
  axisKeyValue: string | undefined;
  fields: readonly QueryResult.ColumnWithId[];
  config: HostConfig;
  axisGroupDescriptors: readonly AnyChartSettingDescriptor[];
  onUpdateAxisKey: (nextKey: string | undefined) => void;
  onUpdateChartPath: (update: { path: string; value: unknown }) => void;
};

/** Axis column picker and merged axis controls for `SeriesAwareVizForm`. */
export function SeriesAwareAxisGroup({
  axisLegend,
  axisKeyValue,
  fields,
  config,
  axisGroupDescriptors,
  onUpdateAxisKey,
  onUpdateChartPath,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="xs">
      <Control
        label={axisLegend}
        spec={{ kind: "columnPicker", dataType: "any" }}
        value={axisKeyValue}
        onChange={(nextValue) => {
          onUpdateAxisKey(
            typeof nextValue === "string" ? nextValue : undefined,
          );
        }}
        fields={fields}
      />
      {axisGroupDescriptors.map((descriptor) => {
        return (
          <Control
            key={descriptor.key}
            label={vizSettingControlLabel(descriptor.label)}
            spec={descriptor.control}
            value={readSetting(config, descriptor.key)}
            onChange={(nextValue) => {
              onUpdateChartPath({ path: descriptor.key, value: nextValue });
            }}
          />
        );
      })}
    </Stack>
  );
}
