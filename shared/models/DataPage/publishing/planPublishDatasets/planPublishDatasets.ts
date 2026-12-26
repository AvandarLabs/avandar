import { isDefined, prop } from "@avandar/utils";
import { match } from "ts-pattern";
import { getLimitedDerivedDatasetSources } from "$/models/DataPage/publishing/getLimitedDerivedDatasetSources/getLimitedDerivedDatasetSources.ts";
import {
  findColumn,
  getCustomBlockers,
  getHeldBackColumnsOfChart,
  getReadColumns,
  hasColumn,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasetsHelpers.ts";
import { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";
import type {
  PlanPublishDatasetsOptions,
  PublishBlocker,
  PublishChart,
  PublishDataset,
  PublishDatasetPlan,
  PublishDatasetsPlan,
  PublishMap,
  PublishWarning,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types.ts";
import type {
  CustomSlice,
  DatasetRef,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasetsHelpers.ts";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

type OneDatasetPlan = {
  columns: PublishDatasetPlan["columns"];
  rowFilters: PublishDatasetPlan["rowFilters"];
  blockers: PublishBlocker[];
  warnings: PublishWarning[];
};

const EVERYTHING: OneDatasetPlan = {
  columns: "all",
  rowFilters: [],
  blockers: [],
  warnings: [],
};

function _getHeldBackWarnings(
  options: Readonly<{
    charts: readonly PublishChart[];
    datasetRef: DatasetRef;
    heldBackColumns: readonly string[];
  }>,
): PublishWarning[] {
  const { charts, datasetRef, heldBackColumns } = options;
  return charts
    .map((chart) => {
      return {
        ...datasetRef,
        kind: "held_back_columns" as const,
        blockId: chart.blockId,
        chartName: chart.name,
        columnNames: getHeldBackColumnsOfChart({ chart, heldBackColumns }),
      };
    })
    .filter(({ columnNames }) => {
      return columnNames.length > 0;
    });
}

/** The author's own columns and rows. They win over what the charts read. */
function _planCustomDataset(
  options: Readonly<{
    availableColumns: readonly string[];
    charts: readonly PublishChart[];
    datasetRef: DatasetRef;
    slice: CustomSlice;
  }>,
): OneDatasetPlan {
  const { availableColumns, charts, datasetRef, slice } = options;
  const columns = Array.from(
    new Set(
      slice.columns
        .map((columnName) => {
          return findColumn({ availableColumns, columnName });
        })
        .filter(isDefined),
    ),
  );
  const heldBackColumns = availableColumns.filter((name) => {
    return !columns.includes(name);
  });
  return {
    columns,
    rowFilters: slice.rowFilters.map((filter) => {
      return {
        ...filter,
        columnName:
          findColumn({ availableColumns, columnName: filter.columnName }) ??
          filter.columnName,
      };
    }),
    blockers: getCustomBlockers(options),
    warnings: _getHeldBackWarnings({ charts, datasetRef, heldBackColumns }),
  };
}

/** Whether every column a chart names is in none of its datasets. */
function _readsOnlyMissingColumns({
  chart,
  datasets,
}: Readonly<{
  chart: PublishChart;
  datasets: readonly PublishDataset[];
}>): boolean {
  if (chart.reads.kind !== "columns") {
    return false;
  }
  const {
    aliases,
    columns,
    sourceColumns,
    sourcePreferredColumns = [],
  } = chart.reads;
  const chartColumns = datasets
    .filter(({ id }) => {
      return chart.datasetIds.includes(id);
    })
    .flatMap(({ availableColumns }) => {
      return availableColumns;
    });
  const ownColumns =
    sourceColumns === undefined
      ? columns.filter((columnName) => {
          return (
            hasColumn({ columnNames: chartColumns, columnName }) ||
            !hasColumn({ columnNames: aliases, columnName })
          );
        })
      : [
          ...sourceColumns,
          ...sourcePreferredColumns.filter((columnName) => {
            return hasColumn({ columnNames: chartColumns, columnName });
          }),
        ];
  return (
    ownColumns.length > 0 &&
    ownColumns.every((columnName) => {
      return !hasColumn({ columnNames: chartColumns, columnName });
    })
  );
}

type PlanDefaultDatasetOptions = {
  availableColumns: readonly string[];
  charts: readonly PublishChart[];
  datasetRef: DatasetRef;
  datasets: readonly PublishDataset[];
  pageFilterColumns: readonly string[];
};

/** Nothing chosen: the columns that charts and page filters read. */
function _planDefaultDataset(
  options: Readonly<PlanDefaultDatasetOptions>,
): OneDatasetPlan {
  const { availableColumns, charts, datasetRef, datasets } = options;
  const everyColumn: OneDatasetPlan = {
    ...EVERYTHING,
    warnings: [{ ...datasetRef, kind: "publishes_every_column" }],
  };
  const brokenCharts = charts.filter((chart) => {
    return _readsOnlyMissingColumns({ chart, datasets });
  });
  if (brokenCharts.length > 0) {
    return {
      ...EVERYTHING,
      blockers: [
        {
          ...datasetRef,
          kind: "missing_chart_columns",
          chartNames: brokenCharts.map(prop("name")),
        },
      ],
    };
  }
  const readColumns = charts.map(({ reads }) => {
    return reads.kind === "columns" ? getReadColumns(reads) : undefined;
  });
  if (!readColumns.every(isDefined)) {
    return everyColumn;
  }
  const namedColumns = [...readColumns.flat(), ...options.pageFilterColumns];
  const columns = availableColumns.filter((columnName) => {
    return hasColumn({ columnNames: namedColumns, columnName });
  });
  if (columns.length === 0) {
    return everyColumn;
  }
  return {
    ...(columns.length === availableColumns.length ? everyColumn : EVERYTHING),
    columns,
  };
}

/**
 * Why a map cannot be published beside a dataset the author limited. A map
 * gets a file of its own, made from the map's settings, so a limit cannot be
 * applied to it.
 */
function _getMapBlocker(
  options: Readonly<{
    map: PublishMap;
    read: PublishMap["reads"][number];
    slice: PublishSliceConfig.T | undefined;
  }>,
): PublishBlocker | undefined {
  const { map, read, slice } = options;
  if (slice?.mode !== "custom") {
    return undefined;
  }
  const blocker = {
    kind: "map_shows_held_back_data" as const,
    mapName: map.name,
    datasetId: read.datasetId,
    datasetName: read.datasetName,
  };
  if (slice.rowFilters.length > 0) {
    return { ...blocker, reason: "rows" };
  }
  if (read.columnNames === "unknown") {
    return { ...blocker, reason: "unknown" };
  }
  const columnNames = read.columnNames.filter((columnName) => {
    return !hasColumn({ columnNames: slice.columns, columnName });
  });
  return columnNames.length > 0
    ? { ...blocker, reason: "columns", columnNames }
    : undefined;
}

type PlanOneDatasetOptions = {
  dataset: PublishDataset;
  charts: readonly PublishChart[];
  datasets: readonly PublishDataset[];
  pageFilterColumns: readonly string[];
  settings: PublishSettings.T;
};

function _planOneDataset(options: Readonly<PlanOneDatasetOptions>) {
  const { dataset, charts, datasets, pageFilterColumns, settings } = options;
  const slice = settings.slices[dataset.id] ?? PublishSliceConfig.DEFAULT;
  const datasetCharts = charts.filter(({ datasetIds }) => {
    return datasetIds.includes(dataset.id);
  });
  const inputs = {
    availableColumns: dataset.availableColumns,
    charts: datasetCharts,
    datasetRef: { datasetId: dataset.id, datasetName: dataset.name },
  };
  const plan = match(slice)
    .with({ mode: "custom" }, (customSlice) => {
      return _planCustomDataset({ ...inputs, slice: customSlice });
    })
    .with({ mode: "all_columns" }, () => {
      return EVERYTHING;
    })
    .with({ mode: "queried" }, () => {
      return _planDefaultDataset({ ...inputs, datasets, pageFilterColumns });
    })
    .exhaustive();
  return {
    ...plan,
    datasetId: dataset.id,
    usedBy: datasetCharts.map(({ blockId }) => {
      return blockId;
    }),
  };
}

function _getMapOnlyCustomBlockers({
  chartDatasetIds,
  maps,
  settings,
}: Readonly<{
  chartDatasetIds: ReadonlySet<Dataset.Id>;
  maps: readonly PublishMap[];
  settings: PublishSettings.T;
}>): PublishBlocker[] {
  const datasetsById = new Map<
    Dataset.Id,
    { datasetName: string; availableColumns: readonly string[] }
  >();
  maps.flatMap((map) => {
    return map.reads;
  }).forEach((read) => {
    if (!chartDatasetIds.has(read.datasetId) && read.availableColumns !== undefined) {
      datasetsById.set(read.datasetId, {
        datasetName: read.datasetName,
        availableColumns: read.availableColumns,
      });
    }
  });
  return Array.from(datasetsById).flatMap(([datasetId, { datasetName, availableColumns }]) => {
    const slice = settings.slices[datasetId];
    return slice?.mode === "custom"
      ? getCustomBlockers({ availableColumns, datasetRef: { datasetId, datasetName }, slice })
      : [];
  });
}

/**
 * Decides exactly which columns and rows of each dataset a publish uploads,
 * what stops it, and what the author should know first. Nothing may be
 * uploaded while `blockers` is not empty.
 */
export function planPublishDatasets(
  options: Readonly<PlanPublishDatasetsOptions>,
): PublishDatasetsPlan {
  const { charts, datasets, maps, pageFilterColumns, settings } = options;
  const plans = datasets.map((dataset) => {
    return _planOneDataset({
      dataset,
      charts,
      datasets,
      pageFilterColumns,
      settings,
    });
  });
  const mapBlockers = maps
    .flatMap((map) => {
      return map.reads.map((read) => {
        return _getMapBlocker({
          map,
          read,
          slice: settings.slices[read.datasetId],
        });
      });
    })
    .filter(isDefined);
  const mapOnlyCustomBlockers = _getMapOnlyCustomBlockers({
    chartDatasetIds: new Set(datasets.map(({ id }) => {
      return id;
    })),
    maps,
    settings,
  });
  const derivedBlockers = Array.from(new Map((options.derivedDatasets ?? []).map((derived) => [derived.datasetId, derived]))).flatMap(([, derived]): PublishBlocker[] => {
    const slice = settings.slices[derived.datasetId];
    const limitedSources = getLimitedDerivedDatasetSources({ derivedDataset: derived, settings });
    return (slice === undefined || slice.mode === "queried") && limitedSources.length > 0
      ? [{ kind: "derived_dataset_needs_choice", datasetId: derived.datasetId, datasetName: derived.datasetName, limitedSources }]
      : [];
  });
  return {
    datasets: plans.map(({ columns, datasetId, rowFilters, usedBy }) => {
      return { datasetId, columns, rowFilters, usedBy };
    }),
    blockers: [
      ...plans.flatMap(({ blockers }) => {
        return blockers;
      }),
      ...mapBlockers,
      ...mapOnlyCustomBlockers,
      ...derivedBlockers,
    ],
    warnings: plans.flatMap(({ warnings }) => {
      return warnings;
    }),
  };
}
