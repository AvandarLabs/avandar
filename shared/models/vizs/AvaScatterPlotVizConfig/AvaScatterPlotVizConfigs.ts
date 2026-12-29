import { convertFromCoordinateVizConfig } from "$/models/vizs/convertBuiltInVizConfig.ts";
import { makeAxisDescriptors } from "$/models/vizs/descriptors/makeAxisDescriptors/makeAxisDescriptors.ts";
import { makeGridDescriptors } from "$/models/vizs/descriptors/makeGridDescriptors.ts";
import { makeLegendPositionDescriptor } from "$/models/vizs/descriptors/makeLegendPositionDescriptor.ts";
import { hydrateScatterSeriesFromQuery } from "$/models/vizs/hydrations/fromQuery/hydrateScatterSeriesFromQuery.ts";
import { hydrateScatterSeriesFromQueryResult } from "$/models/vizs/hydrations/fromQueryResult/hydrateScatterSeriesFromQueryResult/hydrateScatterSeriesFromQueryResult.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type { AvaScatterPlotVizConfig } from "$/models/vizs/AvaScatterPlotVizConfig/AvaScatterPlotVizConfig.types.ts";
import type {
  AvaVizConfigType,
  BuiltInVizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";
import type { AvaScatterSeries } from "$/models/vizs/series.types.ts";
import type { VizSettingDescriptors } from "$/models/vizs/VizSettingDescriptors.types.ts";

const DESCRIPTORS = {
  chart: [
    makeLegendPositionDescriptor<AvaScatterPlotVizConfig>(),
    ...makeAxisDescriptors<AvaScatterPlotVizConfig>({
      axis: "xAxis",
      role: "value",
      rotation: true,
    }),
    ...makeAxisDescriptors<AvaScatterPlotVizConfig>({
      axis: "yAxis",
      role: "value",
    }),
    ...makeGridDescriptors<AvaScatterPlotVizConfig>(),
  ],
  series: [],
} as const satisfies VizSettingDescriptors<
  AvaScatterPlotVizConfig,
  AvaScatterSeries
>;

/**
 * Ava scatter plot viz configs available to ava scatter plot viz config
 * callers.
 */
export const AvaScatterPlotVizConfigs = {
  vizType: "scatter",
  displayName: "Scatter Plot",
  descriptors: DESCRIPTORS,

  /** Create an empty scatter plot config. */
  makeEmptyConfig: (): AvaScatterPlotVizConfig => {
    return { vizType: "scatter", series: [] };
  },

  /**
   * Gives a scatter config with no series one series on the structured
   * query's first two numeric columns, for X and Y, reusing the column when
   * there is only one. Existing series are kept as they are.
   */
  hydrateFromQuery: (
    vizConfig: AvaScatterPlotVizConfig,
    query: PartialStructuredQuery,
  ): AvaScatterPlotVizConfig => {
    return hydrateScatterSeriesFromQuery(vizConfig, query);
  },

  /**
   * Gives a scatter config with no series one series on the result's first
   * two numeric columns, for X and Y, reusing the column when there is only
   * one. Existing series are kept, even ones whose columns the result does
   * not have.
   */
  hydrateFromQueryResult: (
    vizConfig: AvaScatterPlotVizConfig,
    columns: readonly QueryResult.ColumnWithId[],
  ): AvaScatterPlotVizConfig => {
    return hydrateScatterSeriesFromQueryResult(vizConfig, columns);
  },

  /** Convert a scatter config to any other viz type. */
  convertVizConfig: <K extends BuiltInVizType = BuiltInVizType>(
    vizConfig: AvaScatterPlotVizConfig,
    newVizType: K,
  ): AvaVizConfigType<K> => {
    return convertFromCoordinateVizConfig(vizConfig, newVizType);
  },
} as const satisfies IAvaVizConfigModule<"scatter">;
