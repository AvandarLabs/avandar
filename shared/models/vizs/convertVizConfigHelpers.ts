import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { AvaPieChartVizConfig } from "$/models/vizs/AvaPieChartVizConfig/AvaPieChartVizConfig.types.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";
import type {
  AvaBubbleSeries,
  AvaScatterSeries,
  AvaXYSeries,
} from "$/models/vizs/series.types.ts";

/** Map from every built-in viz type to a zero-arg target config builder. */
export type BuiltInTargetBuilders = {
  [K in AvaVizConfig.BuiltInType]: () => AvaVizConfig.For<K>;
};

/** Dispatches a built-in viz conversion and throws on unknown types. */
export function dispatchBuiltInVizTarget<K extends AvaVizConfig.BuiltInType>(
  newVizType: K,
  builders: BuiltInTargetBuilders,
): AvaVizConfig.For<K> {
  if (!Object.hasOwn(builders, newVizType)) {
    throw new Error(`Invalid viz type: ${newVizType}`);
  }
  const build = builders[newVizType];
  return build();
}

type MakeSingleKeyXySeriesOptions = {
  renderAs: "bar" | "line" | "area";
  key: QueryColumn.Id | undefined;
  color?: string;
  label?: string;
};

/** Builds a single-entry XY series array for bar, line, or area targets. */
export function makeSingleKeyXySeries(
  options: MakeSingleKeyXySeriesOptions,
): AvaXYSeries[] {
  if (options.key === undefined) {
    return [];
  }
  const base = {
    key: options.key,
    ...("color" in options ? { color: options.color } : {}),
    ...("label" in options ? { label: options.label } : {}),
  };
  if (options.renderAs === "area") {
    return [{ renderAs: "area", ...base, fillOpacity: 0.6 }];
  }
  return [{ renderAs: options.renderAs, ...base }];
}

/** Builds a default pie chart config with the given name and value keys. */
export function makeDefaultPieConfig(options: {
  nameKey: QueryColumn.Id | undefined;
  valueKey: QueryColumn.Id | undefined;
  seriesColors?: Record<string, string>;
}): AvaPieChartVizConfig {
  return {
    vizType: "pie",
    nameKey: options.nameKey,
    valueKey: options.valueKey,
    ...("seriesColors" in options
      ? { seriesColors: options.seriesColors }
      : {}),
    isDonut: false,
    withLabels: true,
    labelsType: "value",
  };
}

/** Builds single-point scatter and bubble series when both axes are set. */
export function makeSingleCoordinateSeries(
  xKey: QueryColumn.Id | undefined,
  yKey: QueryColumn.Id | undefined,
): { scatter: AvaScatterSeries[]; bubble: AvaBubbleSeries[] } {
  if (xKey === undefined || yKey === undefined) {
    return { scatter: [], bubble: [] };
  }
  return {
    scatter: [{ xKey, key: yKey }],
    bubble: [{ xKey, key: yKey, sizeKey: yKey }],
  };
}
