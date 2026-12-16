import { propPasses, removeAtIndex } from "@avandar/utils";
import { useCallback, useMemo } from "react";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { AvaRadarSeries, AvaXYSeries } from "$/models/vizs/series.types";

/** Cartesian chart configurations supported by `SeriesAwareVizForm`. */
export type XYHostConfig =
  | AvaVizConfig.For<"bar">
  | AvaVizConfig.For<"line">
  | AvaVizConfig.For<"area">;

/** Radar chart configuration supported by `SeriesAwareVizForm`. */
export type RadarHostConfig = AvaVizConfig.For<"radar">;

/** Series-aware chart configurations edited by `SeriesAwareVizForm`. */
export type HostConfig = XYHostConfig | RadarHostConfig;

/** Series mutation and axis-key callbacks for `SeriesAwareVizForm`. */
type SeriesAwareVizActions = {
  numericFields: readonly QueryResult.ColumnWithId[];
  updateAxisKey: (nextKey: string | undefined) => void;
  updateSeriesAt: (
    idx: number,
    nextSeries: AvaXYSeries | AvaRadarSeries,
  ) => void;
  removeSeriesAt: (idx: number) => void;
  addSeries: () => void;
};

function _appendSeriesToConfig<TConfig extends HostConfig>({
  config,
  isRadar,
  nextNumericId,
}: {
  config: TConfig;
  isRadar: boolean;
  nextNumericId: QueryResult.ColumnWithId["id"];
}): TConfig {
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

function _findNextUnusedNumericId({
  series,
  numericFields,
}: {
  series: ReadonlyArray<{ key: QueryResult.ColumnWithId["id"] }>;
  numericFields: readonly QueryResult.ColumnWithId[];
}): QueryResult.ColumnWithId["id"] | undefined {
  const usedKeys = new Set(
    series.map((item) => {
      return item.key;
    }),
  );
  return numericFields.find((col) => {
    return !usedKeys.has(col.id);
  })?.id;
}

/** The config with its axis key set, under `nameKey` for radar hosts. */
function _applyAxisKey<TConfig extends HostConfig>({
  config,
  isRadar,
  nextKey,
}: {
  config: TConfig;
  isRadar: boolean;
  nextKey: string | undefined;
}): TConfig {
  const updated = isRadar
    ? { ...(config as RadarHostConfig), nameKey: nextKey }
    : { ...(config as XYHostConfig), xAxisKey: nextKey };
  return updated as TConfig;
}

/** The config plus one unused numeric series, or undefined if none is left. */
function _buildConfigWithNextSeries<TConfig extends HostConfig>({
  config,
  isRadar,
  numericFields,
}: {
  config: TConfig;
  isRadar: boolean;
  numericFields: readonly QueryResult.ColumnWithId[];
}): TConfig | undefined {
  const nextId = _findNextUnusedNumericId({
    series: config.series,
    numericFields,
  });
  if (nextId === undefined) {
    return undefined;
  }
  return _appendSeriesToConfig({ config, isRadar, nextNumericId: nextId });
}

function _replaceSeriesInConfig<TConfig extends HostConfig>({
  config,
  idx,
  nextSeries,
}: {
  config: TConfig;
  idx: number;
  nextSeries: AvaXYSeries | AvaRadarSeries;
}): TConfig {
  const series = [...config.series];
  series[idx] = nextSeries as never;
  return { ...config, series } as TConfig;
}

function _removeSeriesInConfig<TConfig extends HostConfig>({
  config,
  idx,
}: {
  config: TConfig;
  idx: number;
}): TConfig {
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
      onConfigChange(_applyAxisKey({ config, isRadar, nextKey }));
    },
    [config, isRadar, onConfigChange],
  );
  const updateSeriesAt = useCallback(
    (idx: number, nextSeries: AvaXYSeries | AvaRadarSeries) => {
      onConfigChange(_replaceSeriesInConfig({ config, idx, nextSeries }));
    },
    [config, onConfigChange],
  );
  const removeSeriesAt = useCallback(
    (idx: number) => {
      onConfigChange(_removeSeriesInConfig({ config, idx }));
    },
    [config, onConfigChange],
  );
  const addSeries = useCallback(() => {
    const nextConfig = _buildConfigWithNextSeries({
      config,
      isRadar,
      numericFields,
    });
    if (nextConfig !== undefined) {
      onConfigChange(nextConfig);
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
