import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { DataVizFilters } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import { synchronizeUiVizType } from "./synchronizeUiVizType";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { Props as DataVizPBlockProps } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { ResolveDataTrigger } from "@puckeditor/core";

/**
 * The last config each DataViz block showed for each viz type, so switching
 * a chart back to a viz type restores the settings it had. Held by
 * `useDataVizPBlockConfig` and updated on a viz type change by
 * `makeDataVizPBlockStateFromProps` and `synchronizeUiVizType`.
 *
 * Keyed by block ID because Puck runs one `resolveData` for every DataViz
 * block. Configs keyed by column ID sit under their viz type, and version 0
 * configs keyed by `QueryResult` column name sit under `uiVizConfigs`.
 */
export type DataVizConfigMemory = Record<
  string,
  Partial<AvaVizConfig.Registry> & {
    uiVizConfigs?: Partial<Record<AvaVizConfig.Type, UiVizConfig>>;
  }
>;

type ChangedFlags = Partial<Record<keyof DataVizPBlockProps, boolean>>;

const DEFAULT_VIZ_TYPE = "table" as const;

const DEFAULT_NL_QUERY: DataVizPBlockProps["nlQuery"] = {
  prompt: "",
  rawSql: "",
  generations: [],
};

/**
 * The built-in viz type to build an empty config for. A plugin chart's config
 * needs its manifest, so it falls back to the default like an unset type.
 */
function _getEmptyConfigVizType(
  vizType: AvaVizConfig.Type | undefined,
): AvaVizConfig.BuiltInType {
  return vizType === undefined || vizType === "plugin"
    ? DEFAULT_VIZ_TYPE
    : vizType;
}

type ColumnIdProps = Extract<DataVizPBlockProps, { columnBindingVersion: 1 }>;

function _buildDefaultColumnIdProps({
  columnIdProps,
  blockId,
}: {
  columnIdProps: Partial<ColumnIdProps>;
  blockId: string;
}): ColumnIdProps {
  return {
    columnBindingVersion: 1,
    columnBindings: columnIdProps.columnBindings ?? {
      version: 1,
      scopeKey: blockId,
      sqlKey: "",
      columns: [],
    },
    globalFilterTargets: columnIdProps.globalFilterTargets ?? {},
    nlQuery: columnIdProps.nlQuery ?? DEFAULT_NL_QUERY,
    vizType: columnIdProps.vizType ?? DEFAULT_VIZ_TYPE,
    vizConfig:
      columnIdProps.vizConfig ??
      AvaVizConfigs.makeEmptyConfig(
        _getEmptyConfigVizType(columnIdProps.vizType),
      ),
    globalFilterSubscription:
      columnIdProps.globalFilterSubscription ??
      DataVizFilters.defaultGlobalFilterSubscription,
    localFilters: columnIdProps.localFilters ?? [],
  };
}

function _applyVizTypeSwitch({
  nextProps,
  blockId,
  vizConfigMemory,
}: {
  nextProps: ColumnIdProps;
  blockId: string;
  vizConfigMemory: DataVizConfigMemory;
}): { props: DataVizPBlockProps; vizConfigMemory: DataVizConfigMemory } {
  const outgoingVizConfig = nextProps.vizConfig;
  const blockVizConfigMemory = vizConfigMemory[blockId] ?? {};
  const targetType = nextProps.vizType as AvaVizConfig.BuiltInType;
  const rememberedVizConfig = blockVizConfigMemory[targetType];

  // A remembered config can name columns the current query no longer returns.
  // `DataVizPBlock` runs `AvaVizConfigs.hydrateFromQueryResult` on every
  // render, so it is reconciled there where result columns are available.
  nextProps.vizConfig =
    rememberedVizConfig ??
    AvaVizConfigs.convertVizConfig(outgoingVizConfig, targetType);

  // TypeScript widens the computed union key to `string` and so cannot see
  // that the outgoing config lands under its own `vizType`. The key is taken
  // from the value itself, so the correlation holds by construction.
  const nextBlockVizConfigMemory = {
    ...blockVizConfigMemory,
    [outgoingVizConfig.vizType]: outgoingVizConfig,
  } as Partial<AvaVizConfig.Registry>;

  return {
    props: nextProps,
    vizConfigMemory: {
      ...vizConfigMemory,
      [blockId]: nextBlockVizConfigMemory,
    },
  };
}

type MakeDataVizPBlockStateFromPropsOptions = {
  props: Partial<DataVizPBlockProps>;
  changed: ChangedFlags;
  trigger?: ResolveDataTrigger;
  /** Identifies the Puck block whose config memory is being updated. */
  blockId: string;
  vizConfigMemory: DataVizConfigMemory;
};

/**
 * Creates synchronized DataViz block props and type-specific config memory
 * from the current props. Returns defaults for incomplete saved blocks and
 * restores remembered settings when the visualization type changes.
 */
export function makeDataVizPBlockStateFromProps(
  options: MakeDataVizPBlockStateFromPropsOptions,
): { props: DataVizPBlockProps; vizConfigMemory: DataVizConfigMemory } {
  const { props, changed, trigger, blockId, vizConfigMemory } = options;
  // Puck's load pass marks every field `changed` because its resolver cache
  // is empty. Rewriting here would look like an unsaved edit, and seeding
  // memory from it would record a switch the user never made. Missing filter
  // defaults are filled at render time instead.
  if (trigger === "load") {
    return { props: props as DataVizPBlockProps, vizConfigMemory };
  }
  if (props.columnBindingVersion === 0) {
    return synchronizeUiVizType({ props, changed, blockId, vizConfigMemory });
  }
  const nextProps = _buildDefaultColumnIdProps({
    columnIdProps: props as Partial<ColumnIdProps>,
    blockId,
  });
  // Converting needs a built-in target. A plugin chart's config is built from
  // its manifest, so a bare "plugin" type leaves the config as it is.
  if (
    changed.vizType &&
    nextProps.vizType !== "plugin" &&
    nextProps.vizConfig.vizType !== nextProps.vizType
  ) {
    return _applyVizTypeSwitch({ nextProps, blockId, vizConfigMemory });
  }
  if (changed.vizConfig && nextProps.vizConfig.vizType !== nextProps.vizType) {
    nextProps.vizType = nextProps.vizConfig.vizType;
  }
  return { props: nextProps, vizConfigMemory };
}
