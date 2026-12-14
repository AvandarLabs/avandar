import { convertFromRadarVizConfig } from "$/models/vizs/convertBuiltInVizConfig.ts";
import { makeLegendPositionDescriptor } from "$/models/vizs/descriptors/makeLegendPositionDescriptor.ts";
import { hydrateRadarSeriesFromQuery } from "$/models/vizs/hydrations/fromQuery/hydrateRadarSeriesFromQuery.ts";
import { hydrateRadarSeriesFromQueryResult } from "$/models/vizs/hydrations/fromQueryResult/hydrateRadarSeriesFromQueryResult.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type { AvaRadarChartVizConfig } from "$/models/vizs/AvaRadarChartVizConfig/AvaRadarChartVizConfig.types.ts";
import type {
  AvaVizConfigType,
  BuiltInVizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";
import type { AvaRadarSeries } from "$/models/vizs/series.types.ts";
import type { VizSettingDescriptors } from "$/models/vizs/VizSettingDescriptors.types.ts";

const descriptors: VizSettingDescriptors<
  AvaRadarChartVizConfig,
  AvaRadarSeries
> = {
  chart: [
    {
      key: "withLegend",
      label: "Show legend",
      group: "Legend",
      control: { kind: "switch" },
    },
    makeLegendPositionDescriptor<AvaRadarChartVizConfig>(),
  ],
  series: [
    {
      key: "color",
      appliesTo: "radar",
      composable: true,
      label: "Color",
      group: "Style",
      control: { kind: "color" },
    },
    {
      key: "label",
      appliesTo: "radar",
      composable: true,
      label: "Series label",
      group: "Identity",
      control: { kind: "text", placeholder: "Defaults to column name" },
    },
    {
      key: "strokeWidth",
      appliesTo: "radar",
      composable: true,
      label: "Stroke width",
      group: "Style",
      control: { kind: "number", min: 0, max: 8, step: 1, unit: "px" },
    },
    {
      key: "fillOpacity",
      appliesTo: "radar",
      composable: true,
      label: "Fill opacity",
      group: "Style",
      control: { kind: "number", min: 0, max: 1, step: 0.05 },
    },
  ],
};

/**
 * Ava radar chart viz configs available to ava radar chart viz config callers.
 */
export const AvaRadarChartVizConfigs = {
  vizType: "radar",
  displayName: "Radar Chart",
  descriptors,

  makeEmptyConfig: (): AvaRadarChartVizConfig => {
    return {
      vizType: "radar",
      nameKey: undefined,
      series: [],
      withLegend: true,
    };
  },

  hydrateFromQuery: (
    vizConfig: AvaRadarChartVizConfig,
    query: PartialStructuredQuery,
  ): AvaRadarChartVizConfig => {
    return hydrateRadarSeriesFromQuery(vizConfig, query);
  },

  hydrateFromQueryResult: (
    vizConfig: AvaRadarChartVizConfig,
    columns: readonly QueryResult.ColumnWithId[],
  ): AvaRadarChartVizConfig => {
    return hydrateRadarSeriesFromQueryResult(vizConfig, columns);
  },

  convertVizConfig: <K extends BuiltInVizType = BuiltInVizType>(
    vizConfig: AvaRadarChartVizConfig,
    newVizType: K,
  ): AvaVizConfigType<K> => {
    return convertFromRadarVizConfig(vizConfig, newVizType);
  },
} as const satisfies IAvaVizConfigModule<"radar">;
