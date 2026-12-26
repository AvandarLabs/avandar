import { isDefined, prop } from "@avandar/utils";
import { match } from "ts-pattern";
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
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

type CustomSlice = Extract<PublishSliceConfig.T, { mode: "custom" }>;
type DatasetRef = { datasetId: Dataset.Id; datasetName: string };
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

/** The dataset's own spelling of a column. DuckDB ignores case too. */
function _findColumn(
  availableColumns: readonly string[],
  columnName: string,
): string | undefined {
  return (
    availableColumns.find((name) => {
      return name === columnName;
    }) ??
    availableColumns.find((name) => {
      return name.toLowerCase() === columnName.toLowerCase();
    })
  );
}

function _hasColumn(
  columnNames: readonly string[],
  columnName: string,
): boolean {
  return _findColumn(columnNames, columnName) !== undefined;
}

/** Names that can read physical columns, including schema-dependent bindings. */
function _getReadColumns(
  reads: Readonly<Extract<PublishChart["reads"], { kind: "columns" }>>,
): readonly string[] {
  return [
    ...(reads.sourceColumns ?? reads.columns),
    ...(reads.sourcePreferredColumns ?? []),
  ];
}

function _isRowFilterComplete(filter: PublishSliceConfig.RowFilter): boolean {
  return match(filter)
    .with({ kind: "enum" }, ({ values }) => {
      return values.some((value) => {
        return value.length > 0;
      });
    })
    .with({ kind: "range_number" }, ({ min, max }) => {
      return Number.isFinite(min) || Number.isFinite(max);
    })
    .with({ kind: "range_date" }, ({ start, end }) => {
      return Boolean(start) || Boolean(end);
    })
    .exhaustive();
}

/** The held-back columns a chart uses, or `"unknown"` when nobody can tell. */
function _getHeldBackColumnsOfChart(
  chart: PublishChart,
  heldBackColumns: readonly string[],
): readonly string[] | "unknown" {
  if (heldBackColumns.length === 0) {
    return [];
  }
  return match(chart.reads)
    .with({ kind: "unknown" }, () => {
      return "unknown" as const;
    })
    .with({ kind: "all" }, () => {
      return heldBackColumns;
    })
    .with({ kind: "columns" }, (reads) => {
      const columns = _getReadColumns(reads);
      return heldBackColumns.filter((heldBack) => {
        return _hasColumn(columns, heldBack);
      });
    })
    .exhaustive();
}

function _getCustomBlockers(
  options: Readonly<{
    availableColumns: readonly string[];
    datasetRef: DatasetRef;
    slice: CustomSlice;
  }>,
): PublishBlocker[] {
  const { availableColumns, datasetRef, slice } = options;
  const namedColumns = [
    ...slice.columns,
    ...slice.rowFilters.map((filter) => {
      return filter.columnName;
    }),
  ];
  const columnNames = Array.from(new Set(namedColumns)).filter((name) => {
    return !_hasColumn(availableColumns, name);
  });
  return [
    ...(slice.columns.length === 0
      ? [{ ...datasetRef, kind: "no_columns_selected" as const }]
      : []),
    ...(columnNames.length > 0
      ? [{ ...datasetRef, kind: "missing_columns" as const, columnNames }]
      : []),
    ...slice.rowFilters
      .filter((filter) => {
        return !_isRowFilterComplete(filter);
      })
      .map(({ columnName }) => {
        return {
          ...datasetRef,
          kind: "incomplete_row_filter" as const,
          columnName,
        };
      }),
  ];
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
        .map((name) => {
          return _findColumn(availableColumns, name);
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
          _findColumn(availableColumns, filter.columnName) ?? filter.columnName,
      };
    }),
    blockers: _getCustomBlockers(options),
    warnings: charts
      .map((chart) => {
        return {
          ...datasetRef,
          kind: "held_back_columns" as const,
          blockId: chart.blockId,
          chartName: chart.name,
          columnNames: _getHeldBackColumnsOfChart(chart, heldBackColumns),
        };
      })
      .filter(({ columnNames }) => {
        return columnNames.length > 0;
      }),
  };
}

/** Whether every column a chart names is in none of its datasets. */
function _readsOnlyMissingColumns(
  chart: PublishChart,
  datasets: readonly PublishDataset[],
): boolean {
  if (chart.reads.kind !== "columns") {
    return false;
  }
  const { aliases, columns, sourceColumns, sourcePreferredColumns = [] } = chart.reads;
  const chartColumns = datasets
    .filter(({ id }) => {
      return chart.datasetIds.includes(id);
    })
    .flatMap(({ availableColumns }) => {
      return availableColumns;
    });
  const ownColumns = sourceColumns === undefined
    ? columns.filter((name) => {
      return _hasColumn(chartColumns, name) || !_hasColumn(aliases, name);
    })
    : [
      ...sourceColumns,
      ...sourcePreferredColumns.filter((name) => {
        return _hasColumn(chartColumns, name);
      }),
    ];
  return (
    ownColumns.length > 0 &&
    ownColumns.every((name) => {
      return !_hasColumn(chartColumns, name);
    })
  );
}

/** Nothing chosen: the columns that charts and page filters read. */
function _planDefaultDataset(
  options: Readonly<{
    availableColumns: readonly string[];
    charts: readonly PublishChart[];
    datasetRef: DatasetRef;
    datasets: readonly PublishDataset[];
    pageFilterColumns: readonly string[];
  }>,
): OneDatasetPlan {
  const { availableColumns, charts, datasetRef, datasets } = options;
  const everyColumn: OneDatasetPlan = {
    ...EVERYTHING,
    warnings: [{ ...datasetRef, kind: "publishes_every_column" }],
  };
  const brokenCharts = charts.filter((chart) => {
    return _readsOnlyMissingColumns(chart, datasets);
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
    return reads.kind === "columns" ? _getReadColumns(reads) : undefined;
  });
  if (!readColumns.every(isDefined)) {
    return everyColumn;
  }
  const namedColumns = [...readColumns.flat(), ...options.pageFilterColumns];
  const columns = availableColumns.filter((name) => {
    return _hasColumn(namedColumns, name);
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
  const columnNames = read.columnNames.filter((name) => {
    return !_hasColumn(slice.columns, name);
  });
  return columnNames.length > 0
    ? { ...blocker, reason: "columns", columnNames }
    : undefined;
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
  return {
    datasets: plans.map(({ columns, datasetId, rowFilters, usedBy }) => {
      return { datasetId, columns, rowFilters, usedBy };
    }),
    blockers: [
      ...plans.flatMap(({ blockers }) => {
        return blockers;
      }),
      ...mapBlockers,
    ],
    warnings: plans.flatMap(({ warnings }) => {
      return warnings;
    }),
  };
}
