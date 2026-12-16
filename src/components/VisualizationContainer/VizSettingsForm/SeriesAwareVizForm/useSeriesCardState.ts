import { makeBucketMap, propEq, setValue } from "@avandar/utils";
import { useCallback, useMemo } from "react";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type {
  AvaRadarSeries,
  AvaXYSeries,
  RenderAs,
} from "$/models/vizs/series.types";
import type {
  AnySeriesSettingDescriptor,
  VizSettingGroup,
} from "$/models/vizs/VizSettingDescriptors.types";
import type { HostConfig } from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesAwareVizForm";

type Params = {
  numericFields: readonly QueryResult.ColumnWithId[];
  series: AvaXYSeries | AvaRadarSeries;
  hostVizType: HostConfig["vizType"];
  isRadarHost: boolean;
  onSeriesChange: (nextSeries: AvaXYSeries | AvaRadarSeries) => void;
};

/** Derived descriptor groups and change handlers for one `SeriesCard`. */
type SeriesCardState = {
  seriesRenderAs: RenderAs | "radar";
  groupedDescriptors: Map<VizSettingGroup | "", AnySeriesSettingDescriptor[]>;
  setSeriesPath: (path: string, value: unknown) => void;
  setKey: (nextKey: string | null) => void;
  setRenderAs: (nextRenderAs: string) => void;
};

function _buildUpdatedRenderAsSeries({
  series,
  renderAs,
}: {
  series: AvaXYSeries;
  renderAs: RenderAs;
}): AvaXYSeries {
  const sharedSeriesProps = {
    key: series.key,
    label: series.label,
    color: series.color,
  };
  return renderAs === "area"
    ? { renderAs, ...sharedSeriesProps, fillOpacity: 0.6 }
    : { renderAs, ...sharedSeriesProps };
}

function _getGroupedSeriesDescriptors({
  seriesRenderAs,
  isRadarHost,
  hostVizType,
}: {
  seriesRenderAs: RenderAs | "radar";
  isRadarHost: boolean;
  hostVizType: HostConfig["vizType"];
}): Map<VizSettingGroup | "", AnySeriesSettingDescriptor[]> {
  const sourceModuleVizType: HostConfig["vizType"] =
    seriesRenderAs === "radar" ? "radar" : seriesRenderAs;
  const allDescriptors = AvaVizConfigs.getDescriptors(
    sourceModuleVizType,
  ).series.filter((descriptor) => {
    return descriptor.appliesTo === seriesRenderAs;
  });
  const isComposed = !isRadarHost && seriesRenderAs !== hostVizType;
  const filtered = isComposed
    ? allDescriptors.filter((descriptor) => {
        return descriptor.composable;
      })
    : allDescriptors;
  return makeBucketMap(filtered, {
    keyFn: (descriptor) => {
      return descriptor.group ?? "";
    },
  });
}

function _resolveNumericColumnId({
  numericFields,
  nextKey,
}: {
  numericFields: readonly QueryResult.ColumnWithId[];
  nextKey: string | null;
}): QueryColumn.Id | undefined {
  if (nextKey === null) {
    return undefined;
  }
  return numericFields.find(propEq("id", nextKey as QueryColumn.Id))?.id;
}

function _applySeriesPath({
  series,
  path,
  value,
}: {
  series: AvaXYSeries | AvaRadarSeries;
  path: string;
  value: unknown;
}): AvaXYSeries | AvaRadarSeries {
  return setValue(series as never, path as never, value as never) as
    | AvaXYSeries
    | AvaRadarSeries;
}

function _applySeriesRenderAs({
  series,
  isRadarHost,
  nextRenderAs,
}: {
  series: AvaXYSeries | AvaRadarSeries;
  isRadarHost: boolean;
  nextRenderAs: string;
}): AvaXYSeries | undefined {
  if (isRadarHost) {
    return undefined;
  }
  return _buildUpdatedRenderAsSeries({
    series: series as AvaXYSeries,
    renderAs: nextRenderAs as RenderAs,
  });
}

/** The series' render type and its grouped setting descriptors. */
function useSeriesDescriptorGroups({
  series,
  isRadarHost,
  hostVizType,
}: {
  series: AvaXYSeries | AvaRadarSeries;
  isRadarHost: boolean;
  hostVizType: HostConfig["vizType"];
}): Pick<SeriesCardState, "seriesRenderAs" | "groupedDescriptors"> {
  const seriesRenderAs: RenderAs | "radar" = isRadarHost
    ? "radar"
    : (series as AvaXYSeries).renderAs;
  const groupedDescriptors = useMemo(() => {
    return _getGroupedSeriesDescriptors({
      seriesRenderAs,
      isRadarHost,
      hostVizType,
    });
  }, [seriesRenderAs, isRadarHost, hostVizType]);
  return { seriesRenderAs, groupedDescriptors };
}

/** Computes descriptor groups and update callbacks for a `SeriesCard`. */
export function useSeriesCardState(props: Readonly<Params>): SeriesCardState {
  const { numericFields, series, hostVizType, isRadarHost, onSeriesChange } =
    props;
  const { seriesRenderAs, groupedDescriptors } = useSeriesDescriptorGroups({
    series,
    isRadarHost,
    hostVizType,
  });

  const setSeriesPath = useCallback(
    (path: string, value: unknown) => {
      onSeriesChange(_applySeriesPath({ series, path, value }));
    },
    [series, onSeriesChange],
  );
  const setKey = useCallback(
    (nextKey: string | null) => {
      const columnId = _resolveNumericColumnId({ numericFields, nextKey });
      if (columnId) {
        onSeriesChange({ ...series, key: columnId });
      }
    },
    [series, onSeriesChange, numericFields],
  );
  const setRenderAs = useCallback(
    (nextRenderAs: string) => {
      const updated = _applySeriesRenderAs({
        series,
        isRadarHost,
        nextRenderAs,
      });
      if (updated) {
        onSeriesChange(updated);
      }
    },
    [isRadarHost, series, onSeriesChange],
  );

  return {
    seriesRenderAs,
    groupedDescriptors,
    setSeriesPath,
    setKey,
    setRenderAs,
  };
}
