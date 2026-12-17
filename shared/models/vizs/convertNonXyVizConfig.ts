import {
  dispatchBuiltInVizTarget,
  makeDefaultPieConfig,
  makeSingleCoordinateSeries,
  makeSingleKeyXySeries,
} from "$/models/vizs/convertVizConfigHelpers.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { AvaBubbleChartVizConfig } from "$/models/vizs/AvaBubbleChartVizConfig/AvaBubbleChartVizConfig.types.ts";
import type { AvaFunnelChartVizConfig } from "$/models/vizs/AvaFunnelChartVizConfig/AvaFunnelChartVizConfig.types.ts";
import type { AvaPieChartVizConfig } from "$/models/vizs/AvaPieChartVizConfig/AvaPieChartVizConfig.types.ts";
import type { AvaRadarChartVizConfig } from "$/models/vizs/AvaRadarChartVizConfig/AvaRadarChartVizConfig.types.ts";
import type { AvaScatterPlotVizConfig } from "$/models/vizs/AvaScatterPlotVizConfig/AvaScatterPlotVizConfig.types.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";
import type { BuiltInTargetBuilders } from "$/models/vizs/convertVizConfigHelpers.ts";
import type {
  AvaBubbleSeries,
  AvaRadarSeries,
  AvaScatterSeries,
  AvaXYSeries,
} from "$/models/vizs/series.types.ts";

type CategorySourceVizConfig = AvaPieChartVizConfig | AvaFunnelChartVizConfig;

type CoordinateSourceVizConfig =
  | AvaScatterPlotVizConfig
  | AvaBubbleChartVizConfig;

type XyTargetOptions = {
  xAxisKey: QueryColumn.Id | undefined;
  yAxisKey: QueryColumn.Id | undefined;
  withLegend: boolean;
  chartStyle?: CoordinateSourceVizConfig["chartStyle"];
  color?: string;
  label?: string;
};

function _buildSingleSeries({
  options,
  renderAs,
}: {
  options: XyTargetOptions;
  renderAs: "bar" | "line" | "area";
}): AvaXYSeries[] {
  return makeSingleKeyXySeries({
    renderAs,
    key: options.yAxisKey,
    ...("color" in options ? { color: options.color } : {}),
    ...("label" in options ? { label: options.label } : {}),
  });
}

function _makeXyTargetBuilders(
  options: XyTargetOptions,
): Pick<BuiltInTargetBuilders, "bar" | "line" | "area"> {
  const { xAxisKey, withLegend, chartStyle } = options;
  const base = {
    xAxisKey,
    withLegend,
    ...("chartStyle" in options ? { chartStyle } : {}),
  };
  return {
    bar: () => {
      return {
        vizType: "bar",
        ...base,
        series: _buildSingleSeries({ options, renderAs: "bar" }),
        layout: "group",
      };
    },
    line: () => {
      return {
        vizType: "line",
        ...base,
        series: _buildSingleSeries({ options, renderAs: "line" }),
      };
    },
    area: () => {
      return {
        vizType: "area",
        ...base,
        series: _buildSingleSeries({ options, renderAs: "area" }),
        layout: "default",
      };
    },
  };
}

/** Converts a pie or funnel config to any built-in visualization type. */
export function convertFromCategoryVizConfig<
  K extends AvaVizConfig.BuiltInType,
>(vizConfig: CategorySourceVizConfig, newVizType: K): AvaVizConfig.For<K> {
  if (newVizType === vizConfig.vizType) {
    return vizConfig as AvaVizConfig.For<K>;
  }
  const { nameKey, valueKey, seriesColors } = vizConfig;
  const seriesColor =
    valueKey !== undefined ? seriesColors?.[valueKey] : undefined;
  const coords = makeSingleCoordinateSeries(nameKey, valueKey);
  return dispatchBuiltInVizTarget(newVizType, {
    table: () => {
      return { vizType: "table" };
    },
    ..._makeXyTargetBuilders({
      xAxisKey: nameKey,
      yAxisKey: valueKey,
      withLegend: true,
      color: seriesColor,
    }),
    scatter: () => {
      return { vizType: "scatter", series: coords.scatter };
    },
    pie: () => {
      return makeDefaultPieConfig({ nameKey, valueKey, seriesColors });
    },
    funnel: () => {
      return { vizType: "funnel", nameKey, valueKey, seriesColors };
    },
    radar: () => {
      const radarSeries: AvaRadarSeries[] =
        valueKey === undefined ? [] : [{ key: valueKey, color: seriesColor }];
      return {
        vizType: "radar",
        nameKey,
        series: radarSeries,
        withLegend: true,
      };
    },
    bubble: () => {
      return { vizType: "bubble", series: coords.bubble };
    },
  });
}

function _toScatterSeries(
  series: CoordinateSourceVizConfig["series"],
): AvaScatterSeries[] {
  return series.map((item) => {
    return {
      xKey: item.xKey,
      key: item.key,
      label: item.label,
      color: item.color,
    };
  });
}

function _toBubbleSeries(
  series: CoordinateSourceVizConfig["series"],
): AvaBubbleSeries[] {
  return series.map((item) => {
    return {
      xKey: item.xKey,
      key: item.key,
      sizeKey: item.key,
      label: item.label,
      color: item.color,
    };
  });
}

function _makeCoordinateNonXyBuilders(
  vizConfig: CoordinateSourceVizConfig,
): Pick<
  BuiltInTargetBuilders,
  "table" | "scatter" | "pie" | "funnel" | "radar" | "bubble"
> {
  const { series, chartStyle } = vizConfig;
  const xAxisKey = series[0]?.xKey;
  const yAxisKey = series[0]?.key;
  const radarSeries: AvaRadarSeries[] =
    yAxisKey === undefined ? [] : [{ key: yAxisKey }];
  return {
    table: () => {
      return { vizType: "table" };
    },
    scatter: () => {
      return {
        vizType: "scatter",
        series: _toScatterSeries(series),
        chartStyle,
      };
    },
    pie: () => {
      return makeDefaultPieConfig({ nameKey: xAxisKey, valueKey: yAxisKey });
    },
    funnel: () => {
      return { vizType: "funnel", nameKey: xAxisKey, valueKey: yAxisKey };
    },
    radar: () => {
      return {
        vizType: "radar",
        nameKey: xAxisKey,
        series: radarSeries,
        withLegend: true,
        chartStyle,
      };
    },
    bubble: () => {
      return { vizType: "bubble", series: _toBubbleSeries(series), chartStyle };
    },
  };
}

/** Converts a scatter or bubble config to any built-in visualization type. */
export function convertFromCoordinateVizConfig<
  K extends AvaVizConfig.BuiltInType,
>(vizConfig: CoordinateSourceVizConfig, newVizType: K): AvaVizConfig.For<K> {
  if (newVizType === vizConfig.vizType) {
    return vizConfig as AvaVizConfig.For<K>;
  }
  const first = vizConfig.series[0];
  return dispatchBuiltInVizTarget(newVizType, {
    ..._makeCoordinateNonXyBuilders(vizConfig),
    ..._makeXyTargetBuilders({
      xAxisKey: first?.xKey,
      yAxisKey: first?.key,
      withLegend: true,
      chartStyle: vizConfig.chartStyle,
    }),
  });
}

/** Converts a radar config to any built-in visualization type. */
export function convertFromRadarVizConfig<K extends AvaVizConfig.BuiltInType>(
  vizConfig: AvaRadarChartVizConfig,
  newVizType: K,
): AvaVizConfig.For<K> {
  if (newVizType === "radar") {
    return vizConfig as AvaVizConfig.For<K>;
  }
  const { nameKey, series, withLegend, chartStyle } = vizConfig;
  const first = series[0];
  const coords = makeSingleCoordinateSeries(nameKey, first?.key);
  return dispatchBuiltInVizTarget(newVizType, {
    table: () => {
      return { vizType: "table" };
    },
    ..._makeXyTargetBuilders({
      xAxisKey: nameKey,
      yAxisKey: first?.key,
      withLegend: withLegend ?? true,
      chartStyle,
      color: first?.color,
      label: first?.label,
    }),
    scatter: () => {
      return { vizType: "scatter", series: coords.scatter, chartStyle };
    },
    pie: () => {
      return makeDefaultPieConfig({ nameKey, valueKey: first?.key });
    },
    funnel: () => {
      return { vizType: "funnel", nameKey, valueKey: first?.key };
    },
    radar: () => {
      return vizConfig;
    },
    bubble: () => {
      return { vizType: "bubble", series: coords.bubble, chartStyle };
    },
  });
}
