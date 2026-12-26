import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { SeriesAwareSeriesHeader } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesAwareSeriesHeader";
import { SeriesCard } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesCard";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaRadarSeries, AvaXYSeries } from "$/models/vizs/series.types";
import type { HostConfig } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/useSeriesAwareVizActions";
import type { ReactNode } from "react";

type Props = {
  fields: readonly QueryResult.ColumnWithId[];
  numericFields: readonly QueryResult.ColumnWithId[];
  series: ReadonlyArray<AvaXYSeries | AvaRadarSeries>;
  hostVizType: HostConfig["vizType"];
  isRadar: boolean;
  axisKeyValue: string | undefined;
  onAddSeries: () => void;
  onUpdateSeriesAt: (
    idx: number,
    nextSeries: AvaXYSeries | AvaRadarSeries,
  ) => void;
  onRemoveSeriesAt: (idx: number) => void;
};

/** Series section inside `SeriesAwareVizForm` with add button and cards. */
export function SeriesAwareSeriesGroup(props: Readonly<Props>): ReactNode {
  return (
    <Stack gap="sm">
      <SeriesAwareSeriesHeader
        isRadar={props.isRadar}
        axisKeyValue={props.axisKeyValue}
        isAddDisabled={props.series.length >= props.numericFields.length}
        onAddSeries={props.onAddSeries}
      />
      {props.series.length === 0 ? (
        <Text size="xs" c="dimmed">
          <Trans>
            Add a series to choose which numeric column drives the chart.
          </Trans>
        </Text>
      ) : null}
      {props.series.map((seriesItem, idx) => {
        return (
          <SeriesCard
            key={`${seriesItem.key}-${idx}`}
            fields={props.fields}
            numericFields={props.numericFields}
            series={seriesItem}
            hostVizType={props.hostVizType}
            isRadarHost={props.isRadar}
            onSeriesChange={(nextSeries) => {
              props.onUpdateSeriesAt(idx, nextSeries);
            }}
            onRemove={() => {
              props.onRemoveSeriesAt(idx);
            }}
          />
        );
      })}
    </Stack>
  );
}
