import { convertFromCoordinateVizConfig } from "$/models/vizs/convertBuiltInVizConfig.ts";
import { makeAxisDescriptors } from "$/models/vizs/descriptors/makeAxisDescriptors/makeAxisDescriptors.ts";
import { makeGridDescriptors } from "$/models/vizs/descriptors/makeGridDescriptors.ts";
import { makeLegendPositionDescriptor } from "$/models/vizs/descriptors/makeLegendPositionDescriptor.ts";
import { hydrateBubbleSeriesFromQuery } from "$/models/vizs/hydrations/fromQuery/hydrateBubbleSeriesFromQuery.ts";
import { hydrateBubbleSeriesFromQueryResult } from "$/models/vizs/hydrations/fromQueryResult/hydrateBubbleSeriesFromQueryResult/hydrateBubbleSeriesFromQueryResult.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type { AvaBubbleChartVizConfig } from "$/models/vizs/AvaBubbleChartVizConfig/AvaBubbleChartVizConfig.types.ts";
import type {
  AvaVizConfigType,
  BuiltInVizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";
import type { AvaBubbleSeries } from "$/models/vizs/series.types.ts";
import type { VizSettingDescriptors } from "$/models/vizs/VizSettingDescriptors.types.ts";

const DESCRIPTORS = {
  chart: [
    makeLegendPositionDescriptor<AvaBubbleChartVizConfig>(),
    ...makeAxisDescriptors<AvaBubbleChartVizConfig>({
      axis: "xAxis",
      role: "value",
      rotation: true,
    }),
    ...makeAxisDescriptors<AvaBubbleChartVizConfig>({
      axis: "yAxis",
      role: "value",
    }),
    ...makeGridDescriptors<AvaBubbleChartVizConfig>(),
  ],
  series: [],
} as const satisfies VizSettingDescriptors<
  AvaBubbleChartVizConfig,
  AvaBubbleSeries
>;

/**
 * Ava bubble chart viz configs available to ava bubble chart viz config
 * callers.
 */
export const AvaBubbleChartVizConfigs = {
  vizType: "bubble",
  displayName: "Bubble Chart",
  descriptors: DESCRIPTORS,

  /** Create an empty bubble chart config. */
  makeEmptyConfig: (): AvaBubbleChartVizConfig => {
    return { vizType: "bubble", series: [] };
  },

  /**
   * Gives a bubble config with no series one series on the structured
   * query's first three numeric columns, for X, Y, and size, reusing a
   * column when there are fewer. Existing series are kept as they are.
   */
  hydrateFromQuery: (
    vizConfig: AvaBubbleChartVizConfig,
    query: PartialStructuredQuery,
  ): AvaBubbleChartVizConfig => {
    return hydrateBubbleSeriesFromQuery(vizConfig, query);
  },

  /**
   * Gives a bubble config with no series one series on the result's first
   * three numeric columns, for X, Y, and size, reusing a column when there
   * are fewer. Existing series are kept, even ones whose columns the result
   * does not have.
   */
  hydrateFromQueryResult: (
    vizConfig: AvaBubbleChartVizConfig,
    columns: readonly QueryResult.ColumnWithId[],
  ): AvaBubbleChartVizConfig => {
    return hydrateBubbleSeriesFromQueryResult(vizConfig, columns);
  },

  /** Convert a bubble config to any other viz type. */
  convertVizConfig: <K extends BuiltInVizType = BuiltInVizType>(
    vizConfig: AvaBubbleChartVizConfig,
    newVizType: K,
  ): AvaVizConfigType<K> => {
    return convertFromCoordinateVizConfig(vizConfig, newVizType);
  },
} as const satisfies IAvaVizConfigModule<"bubble">;
