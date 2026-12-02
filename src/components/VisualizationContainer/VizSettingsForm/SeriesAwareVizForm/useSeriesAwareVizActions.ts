import { propPasses, removeAtIndex } from "@avandar/utils";
import { useCallback, useMemo } from "react";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaAreaChartVizConfig } from "$/models/vizs/AvaAreaChartVizConfig/AvaAreaChartVizConfig.types";
import type { AvaBarChartVizConfig } from "$/models/vizs/AvaBarChartVizConfig/AvaBarChartVizConfig.types";
import type { AvaLineChartVizConfig } from "$/models/vizs/AvaLineChartVizConfig/AvaLineChartVizConfig.types";
import type { AvaRadarChartVizConfig } from "$/models/vizs/AvaRadarChartVizConfig/AvaRadarChartVizConfig.types";
import type { AvaRadarSeries, AvaXYSeries } from "$/models/vizs/series.types";

export type XYHostConfig =
  | AvaBarChartVizConfig
  | AvaLineChartVizConfig
  | AvaAreaChartVizConfig;
export type RadarHostConfig = AvaRadarChartVizConfig;
export type HostConfig = XYHostConfig | RadarHostConfig;

export type SeriesAwareVizActions = {
  numericFields: readonly QueryResult.ColumnWithId[];
  updateAxisKey: (nextKey: string | undefined) => void;
  updateSeriesAt: (
    idx: number,
    nextSeries: AvaXYSeries | AvaRadarSeries,
  ) => void;
  removeSeriesAt: (idx: number) => void;
  addSeries: () => void;
};

function _appendSeriesToConfig<TConfig extends HostConfig>(
  config: TConfig,
  isRadar: boolean,
  nextNumericId: QueryResult.ColumnWithId["id"],
): TConfig {
  if (isRadar) {
    const radarConfig = config as RadarHostConfig;
    const nextSeries: AvaRadarSeries = { key: nextNumericId };
    return {
      ...radarConfig,
      series: [...radarConfig.series, nextSeries],
    } as TConfig;
  }
  const xyConfig = config as XYHostConfig;
  const nextSeries: AvaXYSeries = {
    renderAs: xyConfig.vizType,
    key: nextNumericId,
  } as AvaXYSeries;
  return { ...xyConfig, series: [...xyConfig.series, nextSeries] } as TConfig;
}

type UseSeriesAwareVizActionsParams<TConfig extends HostConfig> = {
  fields: readonly QueryResult.ColumnWithId[];
  config: TConfig;
  isRadar: boolean;
  onConfigChange: (nextConfig: TConfig) => void;
};

function _findNextUnusedNumericId(
  series: ReadonlyArray<{ key: QueryResult.ColumnWithId["id"] }>,
  numericFields: readonly QueryResult.ColumnWithId[],
): QueryResult.ColumnWithId["id"] | undefined {
  const usedKeys = new Set(
    series.map((item) => {
      return item.key;
    }),
  );
  return numericFields.find((col) => {
    return !usedKeys.has(col.id);
  })?.id;
}

function _replaceSeriesInConfig<TConfig extends HostConfig>(
  config: TConfig,
  idx: number,
  nextSeries: AvaXYSeries | AvaRadarSeries,
): TConfig {
  const series = [...config.series];
  series[idx] = nextSeries as never;
  return { ...config, series } as TConfig;
}

function _removeSeriesInConfig<TConfig extends HostConfig>(
  config: TConfig,
  idx: number,
): TConfig {
  const series = removeAtIndex<(typeof config.series)[number]>(
    config.series,
    idx,
  );
  return { ...config, series } as TConfig;
}

/** Provides series mutation and axis-key callbacks for `SeriesAwareVizForm`. */
export function useSeriesAwareVizActions<TConfig extends HostConfig>(
  params: UseSeriesAwareVizActionsParams<TConfig>,
): SeriesAwareVizActions {
  const { fields, config, isRadar, onConfigChange } = params;
  const numericFields = useMemo(() => {
    return fields.filter(propPasses("dataType", AvaDataType.isNumeric));
  }, [fields]);

  const updateAxisKey = useCallback(
    (nextKey: string | undefined) => {
      const updated = isRadar
        ? { ...(config as RadarHostConfig), nameKey: nextKey }
        : { ...(config as XYHostConfig), xAxisKey: nextKey };
      onConfigChange(updated as TConfig);
    },
    [config, isRadar, onConfigChange],
  );
  const updateSeriesAt = useCallback(
    (idx: number, nextSeries: AvaXYSeries | AvaRadarSeries) => {
      onConfigChange(_replaceSeriesInConfig(config, idx, nextSeries));
    },
    [config, onConfigChange],
  );
  const removeSeriesAt = useCallback(
    (idx: number) => {
      onConfigChange(_removeSeriesInConfig(config, idx));
    },
    [config, onConfigChange],
  );
  const addSeries = useCallback(() => {
    const nextId = _findNextUnusedNumericId(config.series, numericFields);
    if (nextId !== undefined) {
      onConfigChange(_appendSeriesToConfig(config, isRadar, nextId));
    }
  }, [config, isRadar, numericFields, onConfigChange]);

  return {
    numericFields,
    updateAxisKey,
    updateSeriesAt,
    removeSeriesAt,
    addSeries,
  };
}
