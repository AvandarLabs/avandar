import { match } from "ts-pattern";
import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier.ts";
import { getLimitedDerivedDatasetSources } from "$/models/DataPage/publishing/getLimitedDerivedDatasetSources/getLimitedDerivedDatasetSources.ts";
import type {
  PlanPublishDatasetsOptions,
  PublishBlocker,
  PublishChart,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types.ts";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings.ts";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/** Identifies a dataset in publish blockers and warnings. */
export type DatasetRef = { datasetId: Dataset.Id; datasetName: string };

/** Custom slice configuration narrowed to `mode: "custom"`. */
export type CustomSlice = Extract<PublishSliceConfig.T, { mode: "custom" }>;

/** The dataset's own spelling of a column. DuckDB ignores case too. */
export function findColumn({
  availableColumns,
  columnName,
}: Readonly<{
  availableColumns: readonly string[];
  columnName: string;
}>): string | undefined {
  return (
    availableColumns.find((name) => {
      return name === columnName;
    }) ??
    availableColumns.find((name) => {
      return foldSqlIdentifier(name) === foldSqlIdentifier(columnName);
    })
  );
}

/** Whether a column list contains a column name, ignoring case. */
export function hasColumn({
  columnNames,
  columnName,
}: Readonly<{
  columnNames: readonly string[];
  columnName: string;
}>): boolean {
  return (
    findColumn({ availableColumns: columnNames, columnName }) !== undefined
  );
}

/** Names that read physical columns, including schema-dependent bindings. */
export function getReadColumns(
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
export function getHeldBackColumnsOfChart({
  chart,
  heldBackColumns,
}: Readonly<{
  chart: PublishChart;
  heldBackColumns: readonly string[];
}>): readonly string[] | "unknown" {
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
      const columns = getReadColumns(reads);
      return heldBackColumns.filter((heldBack) => {
        return hasColumn({ columnNames: columns, columnName: heldBack });
      });
    })
    .exhaustive();
}

/** Blockers caused by a custom slice's column or row-filter choices. */
export function getCustomBlockers(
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
    return !hasColumn({ columnNames: availableColumns, columnName: name });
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

/**
 * Blockers for derived datasets whose limited sources need an explicit choice.
 */
export function getDerivedDatasetBlockers({
  derivedDatasets,
  settings,
}: Readonly<{
  derivedDatasets: PlanPublishDatasetsOptions["derivedDatasets"];
  settings: PublishSettings.T;
}>): PublishBlocker[] {
  return Array.from(
    new Map(
      (derivedDatasets ?? []).map((derived) => {
        return [derived.datasetId, derived];
      }),
    ),
  ).flatMap(([, derived]): PublishBlocker[] => {
    const slice = settings.slices[derived.datasetId];
    const limitedSources = getLimitedDerivedDatasetSources({
      derivedDataset: derived,
      settings,
    });
    return (slice === undefined || slice.mode === "queried") &&
      limitedSources.length > 0
      ? [
          {
            kind: "derived_dataset_needs_choice",
            datasetId: derived.datasetId,
            datasetName: derived.datasetName,
            limitedSources,
          },
        ]
      : [];
  });
}
