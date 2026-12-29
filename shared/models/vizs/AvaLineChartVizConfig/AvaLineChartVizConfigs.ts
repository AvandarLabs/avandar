import { convertFromXyVizConfig } from "$/models/vizs/convertBuiltInVizConfig.ts";
import { DEFAULT_CURVE_TYPE } from "$/models/vizs/CurveType.ts";
import { makeAxisDescriptors } from "$/models/vizs/descriptors/makeAxisDescriptors/makeAxisDescriptors.ts";
import { makeGridDescriptors } from "$/models/vizs/descriptors/makeGridDescriptors.ts";
import { makeLegendPositionDescriptor } from "$/models/vizs/descriptors/makeLegendPositionDescriptor.ts";
import { hydrateXYSeriesFromQuery } from "$/models/vizs/hydrations/fromQuery/hydrateXYSeriesFromQuery.ts";
import { hydrateXYSeriesFromQueryResult } from "$/models/vizs/hydrations/fromQueryResult/hydrateXYSeriesFromQueryResult.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type { AvaLineChartVizConfig } from "$/models/vizs/AvaLineChartVizConfig/AvaLineChartVizConfig.types.ts";
import type {
  AvaVizConfigType,
  BuiltInVizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";
import type { AvaLineSeries } from "$/models/vizs/series.types.ts";
import type { VizSettingDescriptors } from "$/models/vizs/VizSettingDescriptors.types.ts";

const CURVE_TYPE_OPTIONS = [
  { value: "monotone", label: "Smooth" },
  { value: "linear", label: "Straight" },
  { value: "natural", label: "Natural" },
  { value: "step", label: "Step" },
] as const;

const descriptors: VizSettingDescriptors<AvaLineChartVizConfig, AvaLineSeries> =
  {
    chart: [
      {
        key: "withLegend",
        label: "Show legend",
        group: "Legend",
        control: { kind: "switch" },
      },
      makeLegendPositionDescriptor<AvaLineChartVizConfig>(),
      ...makeAxisDescriptors<AvaLineChartVizConfig>({
        axis: "xAxis",
        role: "category",
        rotation: true,
      }),
      ...makeAxisDescriptors<AvaLineChartVizConfig>({
        axis: "yAxis",
        role: "value",
      }),
      ...makeGridDescriptors<AvaLineChartVizConfig>(),
    ],
    series: [
      {
        key: "color",
        appliesTo: "line",
        composable: true,
        label: "Color",
        group: "Style",
        control: { kind: "color" },
      },
      {
        key: "label",
        appliesTo: "line",
        composable: true,
        label: "Series label",
        group: "Identity",
        control: { kind: "text", placeholder: "Defaults to column name" },
      },
      {
        key: "curveType",
        appliesTo: "line",
        composable: true,
        label: "Curve",
        group: "Style",
        control: {
          kind: "segmented",
          options: CURVE_TYPE_OPTIONS,
          defaultValue: DEFAULT_CURVE_TYPE,
        },
      },
      {
        key: "strokeWidth",
        appliesTo: "line",
        composable: true,
        label: "Line width",
        group: "Style",
        control: { kind: "number", min: 1, max: 8, step: 1, unit: "px" },
      },
      {
        key: "withDots",
        appliesTo: "line",
        composable: true,
        label: "Show dots",
        group: "Style",
        control: { kind: "switch" },
      },
    ],
  };

/**
 * Ava line chart viz configs available to ava line chart viz config callers.
 */
export const AvaLineChartVizConfigs = {
  vizType: "line",
  displayName: "Line Chart",
  descriptors,

  makeEmptyConfig: (): AvaLineChartVizConfig => {
    return {
      vizType: "line",
      xAxisKey: undefined,
      series: [],
      withLegend: true,
    };
  },

  hydrateFromQuery: (
    vizConfig: AvaLineChartVizConfig,
    query: PartialStructuredQuery,
  ): AvaLineChartVizConfig => {
    return hydrateXYSeriesFromQuery(vizConfig, query, "line");
  },

  hydrateFromQueryResult: (
    vizConfig: AvaLineChartVizConfig,
    columns: readonly QueryResult.ColumnWithId[],
  ): AvaLineChartVizConfig => {
    return hydrateXYSeriesFromQueryResult(vizConfig, columns, "line");
  },

  convertVizConfig: <K extends BuiltInVizType = BuiltInVizType>(
    vizConfig: AvaLineChartVizConfig,
    newVizType: K,
  ): AvaVizConfigType<K> => {
    return convertFromXyVizConfig({
      vizConfig,
      newVizType,
      barLayout: "group",
      areaLayout: "default",
    });
  },
} as const satisfies IAvaVizConfigModule<"line">;
