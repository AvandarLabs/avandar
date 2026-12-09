import { matchLiteral, prop } from "@avandar/utils";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { DashboardFilterMode } from "$/types/dashboard.types";
import type { DashboardFilterRecord } from "@/views/DashboardApp/DashboardFilterStateManager/DashboardFilterStateManager";

/** Public type for global filter subscription mode. */
export type GlobalFilterSubscriptionMode = "all" | "selected" | "none";

/**
 * A local filter saved on a version 0 chart. It names its column by
 * `QueryResult` column name instead of a column ID. `LocalFilter` replaces it:
 * a chart's filters convert once every name binds and the dashboard is saved.
 *
 * Safe to delete, along with the rest of the version 0 chart code, once no
 * `dashboards.config` row holds a DataViz block with `columnBindingVersion: 0`.
 * A chart nobody re-saves stays at version 0, so that takes a backfill first.
 */
export type LegacyLocalFilter = {
  /** Stable identifier used for viewer state. */
  id: string;
  /** Display label shown above the input. */
  label: string;
  /** SQL column targeted by the filter. */
  columnName: string;
  /** Input and SQL-comparison behavior. */
  mode: DashboardFilterMode;
  /** Comma-separated allowed values for selection modes. */
  optionsRaw: string;
  /** Default value, encoded as JSON for multi-select filters. */
  defaultValue: string;
};

/** Local filter that targets a column ID. */
export type LocalFilter = Omit<LegacyLocalFilter, "columnName"> & {
  columnId: QueryColumn.Id;
};

/** Public type for global filter subscription. */
export type GlobalFilterSubscription = {
  /** How the visualization reacts to dashboard filters. */
  mode: GlobalFilterSubscriptionMode;
  /** Filter identifiers used by selected-mode subscriptions. */
  subscribedFilterIds: readonly string[];
};

/** Inputs accepted by data viz filter. */
export type DataVizFilterProps = {
  /** Dashboard-level filters applied to the visualization. */
  globalFilterSubscription: GlobalFilterSubscription;
  /** Visualization-only filters rendered above the chart. */
  localFilters: readonly LocalFilter[];
};

type GetSubscribedFilterIdsFromSubscriptionOptions = {
  subscription: GlobalFilterSubscription;
  registeredFilters: readonly DashboardFilterRecord[];
};

type ParseLocalFilterDefaultValueOptions = {
  defaultValue: string;
  mode: LocalFilter["mode"];
};

type LocalFilterToRecordOptions = {
  filter: LegacyLocalFilter;
  value: string | readonly string[] | undefined;
};

const DEFAULT_GLOBAL_FILTER_SUBSCRIPTION: GlobalFilterSubscription = {
  mode: "all",
  subscribedFilterIds: [],
};

const DEFAULT_DATA_VIZ_FILTER_PROPS: DataVizFilterProps = {
  globalFilterSubscription: DEFAULT_GLOBAL_FILTER_SUBSCRIPTION,
  localFilters: [],
};

function _getSubscribedFilterIdsFromSubscription(
  options: Readonly<GetSubscribedFilterIdsFromSubscriptionOptions>,
): string[] | undefined {
  return matchLiteral(options.subscription.mode, {
    all: () => {
      return undefined;
    },
    none: () => {
      return [];
    },
    selected: () => {
      const liveFilterIds = new Set(
        options.registeredFilters.map(prop("filterId")),
      );
      return options.subscription.subscribedFilterIds.filter((filterId) => {
        return liveFilterIds.has(filterId);
      });
    },
  });
}

function _parseLocalFilterOptions(rawOptions: string): string[] {
  return rawOptions
    .split(",")
    .map((option) => {
      return option.trim();
    })
    .filter((option) => {
      return option.length > 0;
    });
}

function _parseLocalFilterDefaultValue(
  options: Readonly<ParseLocalFilterDefaultValueOptions>,
): string | string[] | undefined {
  if (options.mode !== "select_multi") {
    return options.defaultValue.length > 0 ? options.defaultValue : undefined;
  }

  try {
    const parsedValue = JSON.parse(options.defaultValue) as unknown;
    return Array.isArray(parsedValue)
      ? parsedValue.filter((value): value is string => {
          return typeof value === "string";
        })
      : _parseLocalFilterOptions(options.defaultValue);
  } catch {
    return _parseLocalFilterOptions(options.defaultValue);
  }
}

function _localFilterToRecord(
  options: Readonly<LocalFilterToRecordOptions>,
): DashboardFilterRecord {
  const operator = matchLiteral(options.filter.mode, {
    select_multi: "in" as const,
    contains: "contains" as const,
    select_single: "equals" as const,
  });
  return {
    filterId: options.filter.id,
    columnName: options.filter.columnName,
    label: options.filter.label,
    operator,
    value: options.value,
  };
}

/**
 * Defines per-visualization filter defaults and transforms filter state.
 * Use it, for example, to initialize a chart subscription or parse a local
 * filter's default value for its viewer state.
 */
export const DataVizFilters = {
  /** Default subscription used by new visualization blocks. */
  defaultGlobalFilterSubscription: DEFAULT_GLOBAL_FILTER_SUBSCRIPTION,
  /** Default filter properties used by new visualization blocks. */
  defaultDataVizFilterProps: DEFAULT_DATA_VIZ_FILTER_PROPS,
  /**
   * Returns the dashboard filter IDs a chart's subscription accepts, or
   * `undefined` when it accepts every filter.
   */
  getSubscribedFilterIdsFromSubscription:
    _getSubscribedFilterIdsFromSubscription,
  /** Returns normalized selection options from comma-separated input. */
  parseLocalFilterOptions: _parseLocalFilterOptions,
  /** Returns the viewer value encoded by a local filter default. */
  parseLocalFilterDefaultValue: _parseLocalFilterDefaultValue,
  /** Converts local filter state into the shared dashboard filter shape. */
  localFilterToRecord: _localFilterToRecord,
};
