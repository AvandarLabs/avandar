import { convertFromCategoryVizConfig } from "$/models/vizs/convertBuiltInVizConfig.ts";
import { hydratePieFromQuery } from "$/models/vizs/hydrations/fromQuery/hydratePieFromQuery/hydratePieFromQuery.ts";
import { hydratePieFromQueryResult } from "$/models/vizs/hydrations/fromQueryResult/hydratePieFromQueryResult/hydratePieFromQueryResult.ts";
import { EMPTY_VIZ_SETTING_DESCRIPTORS } from "$/models/vizs/VizSettingDescriptors.types.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type { AvaPieChartVizConfig } from "$/models/vizs/AvaPieChartVizConfig/AvaPieChartVizConfig.types.ts";
import type {
  AvaVizConfigType,
  BuiltInVizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";

/** Ava pie chart viz configs available to ava pie chart viz config callers. */
export const AvaPieChartVizConfigs = {
  vizType: "pie",
  displayName: "Pie Chart",
  descriptors: EMPTY_VIZ_SETTING_DESCRIPTORS,

  makeEmptyConfig: (): AvaPieChartVizConfig => {
    return {
      vizType: "pie",
      nameKey: undefined,
      valueKey: undefined,
      isDonut: false,
      withLabels: true,
      labelsType: "value",
    };
  },

  hydrateFromQuery: (
    vizConfig: AvaPieChartVizConfig,
    query: PartialStructuredQuery,
  ): AvaPieChartVizConfig => {
    return hydratePieFromQuery(vizConfig, query);
  },

  hydrateFromQueryResult: (
    vizConfig: AvaPieChartVizConfig,
    columns: readonly QueryResult.ColumnWithId[],
  ): AvaPieChartVizConfig => {
    return hydratePieFromQueryResult(vizConfig, columns);
  },

  convertVizConfig: <K extends BuiltInVizType = BuiltInVizType>(
    vizConfig: AvaPieChartVizConfig,
    newVizType: K,
  ): AvaVizConfigType<K> => {
    return convertFromCategoryVizConfig(vizConfig, newVizType);
  },
} as const satisfies IAvaVizConfigModule<"pie">;
