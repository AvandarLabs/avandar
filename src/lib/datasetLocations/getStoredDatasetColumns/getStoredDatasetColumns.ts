import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

/**
 * Filters a dataset's catalog columns down to those backed by stored source
 * data, removing the three bound location output columns by exact column ID.
 *
 * Use it wherever stored columns are projected, profiled, or reconciled, such
 * as DuckDB parquet loading, dictionary conversion, or upload reconciliation,
 * so a real stored column named `latitude` is kept while renamed or suffixed
 * location outputs are excluded.
 */
export function getStoredDatasetColumns<
  Column extends Readonly<{ id: string }>,
>(
  options: Readonly<{
    columns: readonly Column[];
    binding?:
      | Readonly<
          Pick<
            DatasetGeocodingBinding.T,
            "latitudeColumnId" | "longitudeColumnId" | "matchColumnId"
          >
        >
      | null
      | undefined;
  }>,
): Column[] {
  const { columns, binding } = options;
  if (binding === null || binding === undefined) {
    return [...columns];
  }
  const outputColumnIds = new Set<string>([
    binding.latitudeColumnId,
    binding.longitudeColumnId,
    binding.matchColumnId,
  ]);
  return columns.filter((column) => {
    return !outputColumnIds.has(column.id);
  });
}
