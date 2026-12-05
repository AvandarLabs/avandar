import { Trans } from "@lingui/react/macro";
import { Card, Stack, Text } from "@mantine/core";
import { SeriesCardHeaderRow } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesCardHeaderRow";
import { SeriesCardRenderAsControl } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesCardRenderAsControl";
import { SeriesDescriptorGroups } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesDescriptorGroups";
import { useSeriesCardState } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/useSeriesCardState";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaRadarSeries, AvaXYSeries } from "$/models/vizs/series.types";
import type { HostConfig } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesAwareVizForm";
import type { ReactNode } from "react";

type Props = {
  fields: readonly QueryResult.ColumnWithId[];
  numericFields: readonly QueryResult.ColumnWithId[];
  series: AvaXYSeries | AvaRadarSeries;
  hostVizType: HostConfig["vizType"];
  isRadarHost: boolean;
  onSeriesChange: (nextSeries: AvaXYSeries | AvaRadarSeries) => void;
  onRemove: () => void;
};

/** Editable configuration card for one series on a series-aware chart. */
export function SeriesCard(props: Props): ReactNode {
  const { numericFields, series, isRadarHost, onRemove } = props;
  const card = useSeriesCardState(props);

  return (
    <Card withBorder shadow="none" padding="sm">
      <Stack gap="xs">
        <SeriesCardHeaderRow
          columnKey={series.key}
          numericFields={numericFields}
          onKeyChange={card.setKey}
          onRemove={onRemove}
        />
        {!isRadarHost ? (
          <SeriesCardRenderAsControl
            value={card.seriesRenderAs}
            onChange={card.setRenderAs}
          />
        ) : null}
        <SeriesDescriptorGroups
          groupedDescriptors={card.groupedDescriptors}
          series={series}
          onSettingChange={card.setSeriesPath}
        />
        {numericFields.length === 0 ? (
          <Text size="xs" c="dimmed">
            <Trans>No numeric columns available to add to this series.</Trans>
          </Text>
        ) : null}
      </Stack>
    </Card>
  );
}
