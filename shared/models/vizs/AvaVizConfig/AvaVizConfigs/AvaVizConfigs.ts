import { registry } from "@avandar/utils";
import { AvaAreaChartVizConfigs } from "$/models/vizs/AvaAreaChartVizConfig/AvaAreaChartVizConfigs.ts";
import { AvaBarChartVizConfigs } from "$/models/vizs/AvaBarChartVizConfig/AvaBarChartVizConfigs.ts";
import { AvaBubbleChartVizConfigs } from "$/models/vizs/AvaBubbleChartVizConfig/AvaBubbleChartVizConfigs.ts";
import { AvaFunnelChartVizConfigs } from "$/models/vizs/AvaFunnelChartVizConfig/AvaFunnelChartVizConfigs.ts";
import { AvaLineChartVizConfigs } from "$/models/vizs/AvaLineChartVizConfig/AvaLineChartVizConfigs.ts";
import { AvaPieChartVizConfigs } from "$/models/vizs/AvaPieChartVizConfig/AvaPieChartVizConfigs.ts";
import { AvaRadarChartVizConfigs } from "$/models/vizs/AvaRadarChartVizConfig/AvaRadarChartVizConfigs.ts";
import { AvaScatterPlotVizConfigs } from "$/models/vizs/AvaScatterPlotVizConfig/AvaScatterPlotVizConfigs.ts";
import { AvaTableVizConfigs } from "$/models/vizs/AvaTableVizConfig/AvaTableVizConfigs.ts";
import { isAvaVizConfigSatisfiedByColumns } from "$/models/vizs/AvaVizConfig/isAvaVizConfigSatisfiedByColumns/isAvaVizConfigSatisfiedByColumns.ts";
import { makeAvaVizConfigFromUiVizConfig } from "$/models/vizs/AvaVizConfig/makeAvaVizConfigFromUiVizConfig/makeAvaVizConfigFromUiVizConfig.ts";
import { makeUiVizConfigFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeUiVizConfigFromAvaVizConfig/makeUiVizConfigFromAvaVizConfig.ts";
import { remapColumnIdsInAvaVizConfig } from "$/models/vizs/AvaVizConfig/remapColumnIdsInAvaVizConfig.ts";
import { remapProvisionalColumnIdsInAvaVizConfig } from "$/models/vizs/AvaVizConfig/remapProvisionalColumnIdsInAvaVizConfig/remapProvisionalColumnIdsInAvaVizConfig.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";
import type {
  AvaVizConfig,
  AvaVizConfigType,
  AvaVizConfigUtilRegistry,
  BuiltInVizType,
  VizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types.ts";
import type { IAvaVizConfigModule } from "$/models/vizs/AvaVizConfig/IAvaVizConfigModule.ts";

const AvaVizConfigModulesRegistry = {
  table: AvaTableVizConfigs,
  bar: AvaBarChartVizConfigs,
  line: AvaLineChartVizConfigs,
  area: AvaAreaChartVizConfigs,
  scatter: AvaScatterPlotVizConfigs,
  pie: AvaPieChartVizConfigs,
  funnel: AvaFunnelChartVizConfigs,
  radar: AvaRadarChartVizConfigs,
  bubble: AvaBubbleChartVizConfigs,
} as const satisfies AvaVizConfigUtilRegistry;

/** Viz types available to ava viz configs callers. */
export const VizTypes = registry<BuiltInVizType>().keys(
  "table",
  "bar",
  "line",
  "area",
  "scatter",
  "pie",
  "funnel",
  "radar",
  "bubble",
);

/**
 * Looks up the `IAvaVizConfigModule` for a viz type, so each `AvaVizConfigs`
 * method can dispatch to that type's implementation.
 */
function _getVizTypeModule<VType extends BuiltInVizType>(
  type: VType,
): IAvaVizConfigModule<VType, AvaVizConfigType<VType>> {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The registry is a union of the nine concrete viz modules, and indexing it
     by the generic VType does not narrow that union to VType's module, which
     TypeScript cannot prove */
  return AvaVizConfigModulesRegistry[type] as unknown as IAvaVizConfigModule<
    VType,
    AvaVizConfigType<VType>
  >;
}

/** Shared ava viz configs configuration. */
export const AvaVizConfigs = {
  /**
   * Get the descriptor registry for a viz type. Used by the
   * settings form to render chart-level controls and to look up
   * series-level controls (including from foreign viz types when a
   * series's `renderAs` differs from the host).
   */
  getDescriptors: <VType extends BuiltInVizType>(
    type: VType,
  ): IAvaVizConfigModule<VType, AvaVizConfigType<VType>>["descriptors"] => {
    return _getVizTypeModule(type).descriptors;
  },

  /** Makes empty config. */
  makeEmptyConfig: <VType extends BuiltInVizType>(
    type: VType,
  ): AvaVizConfigType<VType> => {
    return _getVizTypeModule(type).makeEmptyConfig();
  },

  /**
   * Converts a viz config to another viz type, keeping as many of its columns
   * and settings as the new type can hold. Use it when a chart's type
   * changes, for example when the user picks a new type for a chart.
   *
   * A plugin config has no built-in slots to carry over, so it converts to
   * the new type's empty config. Callers hydrate the result from the current
   * query or result, as they do for a fresh selection.
   * @param currentConfig The current viz config
   * @param newVizType The viz type we are converting to
   * @returns The new viz config
   */
  convertVizConfig: <NewVType extends BuiltInVizType>(
    currentConfig: AvaVizConfig,
    newVizType: NewVType,
  ): AvaVizConfigType<NewVType> => {
    if (currentConfig.vizType === "plugin") {
      return _getVizTypeModule(newVizType).makeEmptyConfig();
    }
    const vizUtils = _getVizTypeModule(currentConfig.vizType);
    return vizUtils.convertVizConfig(currentConfig, newVizType);
  },

  /**
   * Fills a viz config's empty slots with columns picked from a structured
   * query, keeping every slot already set. Use it when the structured query
   * changes, for example when the user changes a column's aggregation.
   *
   * Returns a plugin config unchanged: it is filled from its plugin's
   * manifest when its chart type is picked.
   * @param vizConfig The viz config
   * @param query The query to hydrate values from
   * @returns The new viz config
   */
  hydrateFromQuery: <VType extends VizType>(
    vizConfig: AvaVizConfigType<VType>,
    query: PartialStructuredQuery,
  ): AvaVizConfigType<VType> => {
    const config: AvaVizConfig = vizConfig;
    if (config.vizType === "plugin") {
      return vizConfig;
    }
    const vizUtils = _getVizTypeModule(config.vizType);
    return vizUtils.hydrateFromQuery(config, query) as AvaVizConfigType<VType>;
  },

  /**
   * Fills a viz config's empty slots from a query result's columns, keeping
   * every slot already set. Use it once a result arrives, for example from
   * raw SQL, where there is no structured query to seed from.
   *
   * Returns a plugin config unchanged: it is filled from its plugin's
   * manifest when its chart type is picked.
   * @param vizConfig The viz config
   * @param columns Columns from the executed query result
   * @returns The updated viz config
   */
  hydrateFromQueryResult: <VType extends VizType>(
    vizConfig: AvaVizConfigType<VType>,
    columns: readonly QueryResult.ColumnWithId[],
  ): AvaVizConfigType<VType> => {
    const config: AvaVizConfig = vizConfig;
    if (config.vizType === "plugin") {
      return vizConfig;
    }
    const vizUtils = _getVizTypeModule(config.vizType);
    return vizUtils.hydrateFromQueryResult(
      config,
      columns,
    ) as AvaVizConfigType<VType>;
  },

  /**
   * Whether two viz configs match in every slot and setting. Use it to skip a
   * state update when filling a config from a query result changed nothing,
   * for example when the same result arrives again.
   */
  isEqual: (a: Readonly<AvaVizConfig>, b: Readonly<AvaVizConfig>): boolean => {
    return JSON.stringify(a) === JSON.stringify(b);
  },

  /**
   * Whether a chart config can be drawn in full from a query result: every
   * column it reads is in the result and every required slot is set.
   */
  isSatisfiedByColumns: isAvaVizConfigSatisfiedByColumns,

  /**
   * Replaces each column ID in a chart config with that column's current
   * `QueryResult` column name, the form renderers read.
   */
  toUiVizConfig: makeUiVizConfigFromAvaVizConfig,

  /**
   * Replaces each `QueryResult` column name in a name-keyed chart config with
   * the ID of the one column that has that name.
   */
  makeFromUiVizConfig: makeAvaVizConfigFromUiVizConfig,

  /**
   * Replaces provisional SQL column IDs in a chart config with the IDs of the
   * same expressions in the current result.
   */
  remapProvisionalColumnIds: remapProvisionalColumnIdsInAvaVizConfig,

  /** Moves each chart slot to its replacement column, if known. */
  remapColumnIds: remapColumnIdsInAvaVizConfig,
};
