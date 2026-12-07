import { ChartLayout } from "$/models/vizs/ChartLayout.ts";
import { convertFromXyVizConfig } from "$/models/vizs/convertBuiltInVizConfig.ts";
import { makeAxisDescriptors } from "$/models/vizs/descriptors/makeAxisDescriptors/makeAxisDescriptors.ts";
import { makeGridDescriptors } from "$/models/vizs/descriptors/makeGridDescriptors.ts";
import { makeLegendPositionDescriptor } from "$/models/vizs/descriptors/makeLegendPositionDescriptor.ts";
import { hydrateXYSeriesFromQuery } from "$/models/vizs/hydrations/fromQuery/hydrateXYSeriesFromQuery.ts";
import { hydrateXYSeriesFromQueryResult } from "$/models/vizs/hydrations/fromQueryResult/hydrateXYSeriesFromQueryResult.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type { AvaBarChartVizConfig } from "$/models/vizs/AvaBarChartVizConfig/AvaBarChartVizConfig.types.ts";
import type {
  AvaVizConfigType,
  BuiltInVizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";
import type { AvaBarSeries } from "$/models/vizs/series.types.ts";
import type { VizSettingDescriptors } from "$/models/vizs/VizSettingDescriptors.types.ts";

const BAR_LAYOUT_OPTIONS = [
  { value: "group", label: "Grouped" },
  { value: "stack", label: "Stacked" },
  { value: "percent", label: "100% stacked" },
] as const;

const BAR_GAP_OPTIONS = [
  { value: "default", label: "Default" },
  { value: "none", label: "None" },
] as const;

const descriptors: VizSettingDescriptors<AvaBarChartVizConfig, AvaBarSeries> = {
  chart: [
    {
      key: "layout",
      label: "Bar layout",
      group: "Layout",
      control: { kind: "segmented", options: BAR_LAYOUT_OPTIONS },
    },
    {
      key: "barGap",
      label: "Bar gap",
      group: "Style",
      control: { kind: "segmented", options: BAR_GAP_OPTIONS },
    },
    {
      key: "withLegend",
      label: "Show legend",
      group: "Legend",
      control: { kind: "switch" },
    },
    makeLegendPositionDescriptor<AvaBarChartVizConfig>(),
    ...makeAxisDescriptors<AvaBarChartVizConfig>({
      axis: "xAxis",
      role: "category",
      rotation: true,
    }),
    ...makeAxisDescriptors<AvaBarChartVizConfig>({
      axis: "yAxis",
      role: "value",
    }),
    ...makeGridDescriptors<AvaBarChartVizConfig>(),
  ],
  series: [
    {
      key: "color",
      appliesTo: "bar",
      composable: true,
      label: "Color",
      group: "Style",
      control: { kind: "color" },
    },
    {
      key: "label",
      appliesTo: "bar",
      composable: true,
      label: "Series label",
      group: "Identity",
      control: { kind: "text", placeholder: "Defaults to column name" },
    },
    {
      key: "fillOpacity",
      appliesTo: "bar",
      composable: true,
      label: "Fill opacity",
      group: "Style",
      control: { kind: "number", min: 0, max: 1, step: 0.05 },
    },
    {
      key: "stackId",
      appliesTo: "bar",
      composable: true,
      label: "Stack group",
      group: "Style",
      control: { kind: "text", placeholder: "Series in the same group stack" },
    },
  ],
};

/** Ava bar chart viz configs available to ava bar chart viz config callers. */
export const AvaBarChartVizConfigs = {
  vizType: "bar",
  displayName: "Bar Chart",
  descriptors,

  makeEmptyConfig: (): AvaBarChartVizConfig => {
    return {
      vizType: "bar",
      xAxisKey: undefined,
      series: [],
      layout: "group",
      withLegend: true,
    };
  },

  hydrateFromQuery: (
    vizConfig: AvaBarChartVizConfig,
    query: PartialStructuredQuery,
  ): AvaBarChartVizConfig => {
    return hydrateXYSeriesFromQuery(vizConfig, query, "bar");
  },

  hydrateFromQueryResult: (
    vizConfig: AvaBarChartVizConfig,
    columns: readonly QueryResult.ColumnWithId[],
  ): AvaBarChartVizConfig => {
    return hydrateXYSeriesFromQueryResult(vizConfig, columns, "bar");
  },

  convertVizConfig: <K extends BuiltInVizType = BuiltInVizType>(
    vizConfig: AvaBarChartVizConfig,
    newVizType: K,
  ): AvaVizConfigType<K> => {
    return convertFromXyVizConfig({
      vizConfig,
      newVizType,
      barLayout: vizConfig.layout,
      areaLayout: ChartLayout.getAreaLayoutFromBarLayout(vizConfig.layout),
    });
  },
} as const satisfies IAvaVizConfigModule<"bar">;
