import { convertFromCategoryVizConfig } from "$/models/vizs/convertBuiltInVizConfig.ts";
import { hydratePieFromQuery } from "$/models/vizs/hydrations/fromQuery/hydratePieFromQuery/hydratePieFromQuery.ts";
import { hydratePieFromQueryResult } from "$/models/vizs/hydrations/fromQueryResult/hydratePieFromQueryResult/hydratePieFromQueryResult.ts";
import { EMPTY_VIZ_SETTING_DESCRIPTORS } from "$/models/vizs/VizSettingDescriptors.types.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type { AvaFunnelChartVizConfig } from "$/models/vizs/AvaFunnelChartVizConfig/AvaFunnelChartVizConfig.types.ts";
import type {
  AvaVizConfigType,
  BuiltInVizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";

/**
 * Ava funnel chart viz configs available to ava funnel chart viz config
 * callers.
 */
export const AvaFunnelChartVizConfigs = {
  vizType: "funnel",
  displayName: "Funnel Chart",
  descriptors: EMPTY_VIZ_SETTING_DESCRIPTORS,

  makeEmptyConfig: (): AvaFunnelChartVizConfig => {
    return { vizType: "funnel", nameKey: undefined, valueKey: undefined };
  },

  hydrateFromQuery: (
    vizConfig: AvaFunnelChartVizConfig,
    query: PartialStructuredQuery,
  ): AvaFunnelChartVizConfig => {
    return hydratePieFromQuery(vizConfig, query);
  },

  hydrateFromQueryResult: (
    vizConfig: AvaFunnelChartVizConfig,
    columns: readonly QueryResult.ColumnWithId[],
  ): AvaFunnelChartVizConfig => {
    return hydratePieFromQueryResult(vizConfig, columns);
  },

  convertVizConfig: <K extends BuiltInVizType = BuiltInVizType>(
    vizConfig: AvaFunnelChartVizConfig,
    newVizType: K,
  ): AvaVizConfigType<K> => {
    return convertFromCategoryVizConfig(vizConfig, newVizType);
  },
} as const satisfies IAvaVizConfigModule<"funnel">;
