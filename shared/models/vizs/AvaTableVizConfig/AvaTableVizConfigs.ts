import { convertFromTableVizConfig } from "$/models/vizs/convertBuiltInVizConfig.ts";
import { EMPTY_VIZ_SETTING_DESCRIPTORS } from "$/models/vizs/VizSettingDescriptors.types.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { AvaTableVizConfig } from "$/models/vizs/AvaTableVizConfig/AvaTableVizConfig.types.ts";
import type {
  AvaVizConfigType,
  BuiltInVizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";

/** Ava table viz configs available to ava table viz config callers. */
export const AvaTableVizConfigs = {
  vizType: "table",
  displayName: "Table",
  descriptors: EMPTY_VIZ_SETTING_DESCRIPTORS,

  makeEmptyConfig: (): AvaTableVizConfig => {
    return { vizType: "table" };
  },

  hydrateFromQuery: (vizConfig: AvaTableVizConfig): AvaTableVizConfig => {
    return vizConfig;
  },

  hydrateFromQueryResult: (
    vizConfig: AvaTableVizConfig,
    _columns: readonly QueryResult.ColumnWithId[],
  ): AvaTableVizConfig => {
    return vizConfig;
  },

  convertVizConfig: <K extends BuiltInVizType = BuiltInVizType>(
    vizConfig: AvaTableVizConfig,
    newVizType: K,
  ): AvaVizConfigType<K> => {
    return convertFromTableVizConfig(vizConfig, newVizType);
  },
} as const satisfies IAvaVizConfigModule<"table">;
