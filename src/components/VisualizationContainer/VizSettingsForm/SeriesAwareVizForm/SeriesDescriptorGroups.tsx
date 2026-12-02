import { Box, Stack, Text } from "@mantine/core";
import { vizSettingControlLabel } from "$/copy/vizSettingControlLabel/vizSettingControlLabel";
import { vizSettingGroupLabel } from "$/copy/vizSettingGroupLabel";
import { Control } from "@/components/VisualizationContainer/VizSettingsForm/Control/Control";
import { readSetting } from "@/components/VisualizationContainer/VizSettingsForm/readSetting";
import type { AvaRadarSeries, AvaXYSeries } from "$/models/vizs/series.types";
import type {
  AnySeriesSettingDescriptor,
  VizSettingGroup,
} from "$/models/vizs/VizSettingDescriptors.types";
import type { ReactNode } from "react";

type Props = {
  groupedDescriptors: Map<VizSettingGroup | "", AnySeriesSettingDescriptor[]>;
  series: AvaXYSeries | AvaRadarSeries;
  onSettingChange: (path: string, value: unknown) => void;
};

/** Renders grouped per-series setting controls inside a `SeriesCard`. */
export function SeriesDescriptorGroups({
  groupedDescriptors,
  series,
  onSettingChange,
}: Readonly<Props>): ReactNode {
  return Array.from(groupedDescriptors.entries()).map(([group, descs]) => {
    return (
      <Box key={group}>
        {group === "" ? null : (
          <Text fw={500} size="xs" c="dimmed" mt="xs" mb={4}>
            {vizSettingGroupLabel(group)}
          </Text>
        )}
        <Stack gap="xs">
          {descs.map((desc) => {
            return (
              <Control
                key={desc.key}
                label={vizSettingControlLabel(desc.label)}
                spec={desc.control}
                value={readSetting(series, desc.key)}
                onChange={(nextValue) => {
                  onSettingChange(desc.key, nextValue);
                }}
              />
            );
          })}
        </Stack>
      </Box>
    );
  });
}
