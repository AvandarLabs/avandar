import { convertSeriesRenderAs } from "$/models/vizs/convertSeriesRenderAs.ts";
import {
  dispatchBuiltInVizTarget,
  makeDefaultPieConfig,
  makeSingleCoordinateSeries,
} from "$/models/vizs/convertVizConfigHelpers.ts";
import type { AvaAreaChartVizConfig } from "$/models/vizs/AvaAreaChartVizConfig/AvaAreaChartVizConfig.types.ts";
import type { AvaBarChartVizConfig } from "$/models/vizs/AvaBarChartVizConfig/AvaBarChartVizConfig.types.ts";
import type { AvaLineChartVizConfig } from "$/models/vizs/AvaLineChartVizConfig/AvaLineChartVizConfig.types.ts";
import type { AvaTableVizConfig } from "$/models/vizs/AvaTableVizConfig/AvaTableVizConfig.types.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";
import type { BuiltInTargetBuilders } from "$/models/vizs/convertVizConfigHelpers.ts";
import type {
  AvaRadarSeries,
  AvaXYSeries,
} from "$/models/vizs/series.types.ts";

export {
  convertFromCategoryVizConfig,
  convertFromCoordinateVizConfig,
  convertFromRadarVizConfig,
} from "$/models/vizs/convertNonXyVizConfig.ts";

type XySourceVizConfig =
  | AvaAreaChartVizConfig
  | AvaBarChartVizConfig
  | AvaLineChartVizConfig;

const _EMPTY_TARGET_BUILDERS: Omit<BuiltInTargetBuilders, "table"> = {
  bar: () => {
    return {
      vizType: "bar",
      xAxisKey: undefined,
      series: [],
      layout: "group",
      withLegend: true,
    };
  },
  line: () => {
    return {
      vizType: "line",
      xAxisKey: undefined,
      series: [],
      withLegend: true,
    };
  },
  area: () => {
    return {
      vizType: "area",
      xAxisKey: undefined,
      series: [],
      layout: "default",
      withLegend: true,
    };
  },
  scatter: () => {
    return { vizType: "scatter", series: [] };
  },
  pie: () => {
    return makeDefaultPieConfig({ nameKey: undefined, valueKey: undefined });
  },
  funnel: () => {
    return { vizType: "funnel", nameKey: undefined, valueKey: undefined };
  },
  radar: () => {
    return {
      vizType: "radar",
      nameKey: undefined,
      series: [],
      withLegend: true,
    };
  },
  bubble: () => {
    return { vizType: "bubble", series: [] };
  },
};

/** Converts a table config to any built-in visualization type. */
export function convertFromTableVizConfig<K extends AvaVizConfig.BuiltInType>(
  vizConfig: AvaTableVizConfig,
  newVizType: K,
): AvaVizConfig.For<K> {
  return dispatchBuiltInVizTarget(newVizType, {
    table: () => {
      return vizConfig;
    },
    ..._EMPTY_TARGET_BUILDERS,
  });
}

function _makeXyToNonXyBuilders(
  vizConfig: XySourceVizConfig,
): Pick<
  BuiltInTargetBuilders,
  "table" | "scatter" | "pie" | "funnel" | "radar" | "bubble"
> {
  const { xAxisKey, series, withLegend, chartStyle } = vizConfig;
  const first = series[0];
  const coords = makeSingleCoordinateSeries(xAxisKey, first?.key);
  const radarSeries: AvaRadarSeries[] = first
    ? [{ key: first.key, label: first.label, color: first.color }]
    : [];
  return {
    table: () => {
      return { vizType: "table" };
    },
    scatter: () => {
      return { vizType: "scatter", series: coords.scatter, chartStyle };
    },
    pie: () => {
      return makeDefaultPieConfig({ nameKey: xAxisKey, valueKey: first?.key });
    },
    funnel: () => {
      return { vizType: "funnel", nameKey: xAxisKey, valueKey: first?.key };
    },
    radar: () => {
      return {
        vizType: "radar",
        nameKey: xAxisKey,
        series: radarSeries,
        withLegend,
        chartStyle,
      };
    },
    bubble: () => {
      return { vizType: "bubble", series: coords.bubble, chartStyle };
    },
  };
}

function _makeXyToXyBuilders(options: {
  vizConfig: XySourceVizConfig;
  barLayout: AvaBarChartVizConfig["layout"];
  areaLayout: AvaAreaChartVizConfig["layout"];
}): Pick<BuiltInTargetBuilders, "bar" | "line" | "area"> {
  const { xAxisKey, series, withLegend, chartStyle } = options.vizConfig;
  const mapSeries = (target: "bar" | "line" | "area"): AvaXYSeries[] => {
    return series.map((item) => {
      return convertSeriesRenderAs(item, target);
    }) as AvaXYSeries[];
  };
  return {
    bar: () => {
      return {
        vizType: "bar",
        xAxisKey,
        series: mapSeries("bar"),
        layout: options.barLayout,
        withLegend,
        chartStyle,
      };
    },
    line: () => {
      return {
        vizType: "line",
        xAxisKey,
        series: mapSeries("line"),
        withLegend,
        chartStyle,
      };
    },
    area: () => {
      return {
        vizType: "area",
        xAxisKey,
        series: mapSeries("area"),
        layout: options.areaLayout,
        withLegend,
        chartStyle,
      };
    },
  };
}

type ConvertFromXyVizConfigOptions<K extends AvaVizConfig.BuiltInType> = {
  vizConfig: XySourceVizConfig;
  newVizType: K;
  barLayout: AvaBarChartVizConfig["layout"];
  areaLayout: AvaAreaChartVizConfig["layout"];
};

/** Converts an area, bar, or line config to any built-in visualization type. */
export function convertFromXyVizConfig<K extends AvaVizConfig.BuiltInType>(
  options: ConvertFromXyVizConfigOptions<K>,
): AvaVizConfig.For<K> {
  if (options.newVizType === options.vizConfig.vizType) {
    return options.vizConfig as AvaVizConfig.For<K>;
  }
  return dispatchBuiltInVizTarget(options.newVizType, {
    ..._makeXyToNonXyBuilders(options.vizConfig),
    ..._makeXyToXyBuilders(options),
  });
}
