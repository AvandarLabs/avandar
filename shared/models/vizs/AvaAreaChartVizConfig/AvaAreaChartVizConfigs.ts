import { ChartLayout } from "$/models/vizs/ChartLayout.ts";
import { convertFromXyVizConfig } from "$/models/vizs/convertBuiltInVizConfig.ts";
import { DEFAULT_CURVE_TYPE } from "$/models/vizs/CurveType.ts";
import { makeAxisDescriptors } from "$/models/vizs/descriptors/makeAxisDescriptors/makeAxisDescriptors.ts";
import { makeGridDescriptors } from "$/models/vizs/descriptors/makeGridDescriptors.ts";
import { makeLegendPositionDescriptor } from "$/models/vizs/descriptors/makeLegendPositionDescriptor.ts";
import { hydrateXYSeriesFromQuery } from "$/models/vizs/hydrations/fromQuery/hydrateXYSeriesFromQuery.ts";
import { hydrateXYSeriesFromQueryResult } from "$/models/vizs/hydrations/fromQueryResult/hydrateXYSeriesFromQueryResult.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type { AvaAreaChartVizConfig } from "$/models/vizs/AvaAreaChartVizConfig/AvaAreaChartVizConfig.types.ts";
import type {
  AvaVizConfigType,
  BuiltInVizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";
import type { AvaAreaSeries } from "$/models/vizs/series.types.ts";
import type { VizSettingDescriptors } from "$/models/vizs/VizSettingDescriptors.types.ts";

const CURVE_TYPE_OPTIONS = [
  { value: "monotone", label: "Smooth" },
  { value: "linear", label: "Straight" },
  { value: "natural", label: "Natural" },
  { value: "step", label: "Step" },
] as const;

const AREA_LAYOUT_OPTIONS = [
  { value: "default", label: "Overlapping" },
  { value: "stacked", label: "Stacked" },
  { value: "percent", label: "100% stacked" },
  { value: "split", label: "Split (+/-)" },
] as const;

const descriptors: VizSettingDescriptors<AvaAreaChartVizConfig, AvaAreaSeries> =
  {
    chart: [
      {
        key: "layout",
        label: "Area layout",
        group: "Layout",
        control: { kind: "segmented", options: AREA_LAYOUT_OPTIONS },
      },
      {
        key: "withLegend",
        label: "Show legend",
        group: "Legend",
        control: { kind: "switch" },
      },
      makeLegendPositionDescriptor<AvaAreaChartVizConfig>(),
      ...makeAxisDescriptors<AvaAreaChartVizConfig>({
        axis: "xAxis",
        role: "category",
        rotation: true,
      }),
      ...makeAxisDescriptors<AvaAreaChartVizConfig>({
        axis: "yAxis",
        role: "value",
      }),
      ...makeGridDescriptors<AvaAreaChartVizConfig>(),
    ],
    series: [
      {
        key: "color",
        appliesTo: "area",
        composable: true,
        label: "Color",
        group: "Style",
        control: { kind: "color" },
      },
      {
        key: "label",
        appliesTo: "area",
        composable: true,
        label: "Series label",
        group: "Identity",
        control: { kind: "text", placeholder: "Defaults to column name" },
      },
      {
        key: "curveType",
        appliesTo: "area",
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
        appliesTo: "area",
        composable: true,
        label: "Stroke width",
        group: "Style",
        control: { kind: "number", min: 0, max: 8, step: 1, unit: "px" },
      },
      {
        key: "fillOpacity",
        appliesTo: "area",
        composable: true,
        label: "Fill opacity",
        group: "Style",
        control: { kind: "number", min: 0, max: 1, step: 0.05 },
      },
      {
        key: "withDots",
        appliesTo: "area",
        composable: true,
        label: "Show dots",
        group: "Style",
        control: { kind: "switch" },
      },
    ],
  };

/**
 * Ava area chart viz configs available to ava area chart viz config callers.
 */
export const AvaAreaChartVizConfigs = {
  vizType: "area",
  displayName: "Area Chart",
  descriptors,

  makeEmptyConfig: (): AvaAreaChartVizConfig => {
    return {
      vizType: "area",
      xAxisKey: undefined,
      series: [],
      layout: "default",
      withLegend: true,
    };
  },

  hydrateFromQuery: (
    vizConfig: AvaAreaChartVizConfig,
    query: PartialStructuredQuery,
  ): AvaAreaChartVizConfig => {
    return hydrateXYSeriesFromQuery(vizConfig, query, "area");
  },

  hydrateFromQueryResult: (
    vizConfig: AvaAreaChartVizConfig,
    columns: readonly QueryResult.ColumnWithId[],
  ): AvaAreaChartVizConfig => {
    return hydrateXYSeriesFromQueryResult(vizConfig, columns, "area");
  },

  convertVizConfig: <K extends BuiltInVizType = BuiltInVizType>(
    vizConfig: AvaAreaChartVizConfig,
    newVizType: K,
  ): AvaVizConfigType<K> => {
    return convertFromXyVizConfig({
      vizConfig,
      newVizType,
      barLayout: ChartLayout.getBarLayoutFromAreaLayout(vizConfig.layout),
      areaLayout: vizConfig.layout,
    });
  },
} as const satisfies IAvaVizConfigModule<"area">;
