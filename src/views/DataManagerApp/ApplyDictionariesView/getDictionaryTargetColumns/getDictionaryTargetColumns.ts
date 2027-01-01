import { getStoredDatasetColumns } from "@/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

/**
 * Selects the dataset columns that dictionaries may apply to, in `columnIdx`
 * order, excluding bound location output columns and keep-original copies.
 * Returns `undefined` while either columns or location settings are pending
 * so unverified output columns are never exposed to raw dictionary reads.
 *
 * Used by `useApplyDictionariesData` so matching, profiling, preview, and
 * unmatched-value queries only ever see stored target columns.
 */
export function getDictionaryTargetColumns(
  options: Readonly<{
    columns: readonly DatasetColumn.T[] | undefined;
    locationSettings:
      | Readonly<
          Pick<
            DatasetGeocodingBinding.T,
            "latitudeColumnId" | "longitudeColumnId" | "matchColumnId"
          >
        >
      | null
      | undefined;
  }>,
): DatasetColumn.T[] | undefined {
  const { columns, locationSettings } = options;
  if (columns === undefined || locationSettings === undefined) {
    return undefined;
  }
  return getStoredDatasetColumns({
    columns,
    binding: locationSettings,
  })
    .filter((column) => {
      return column.dictionaryBindingId === undefined;
    })
    .sort((columnA, columnB) => {
      return columnA.columnIdx - columnB.columnIdx;
    });
}
