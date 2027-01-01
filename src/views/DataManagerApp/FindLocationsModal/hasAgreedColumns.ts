import type { AgreedRunSummary } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/**
 * Reads the dataset's columns from the server and reports whether it still
 * has every address column the person agreed to. Rejects when they cannot be
 * read. Use it before acting on an agreement, because a column can be removed
 * at any time after it.
 */
export async function hasAgreedColumns(
  agreed: Readonly<Pick<AgreedRunSummary, "expectedBinding" | "services">>,
): Promise<boolean> {
  const { expectedBinding, services } = agreed;
  const columns = await services.getDatasetColumns({
    datasetId: expectedBinding.datasetId,
  });
  const columnIds = new Set(
    columns.map((column) => {
      return column.id;
    }),
  );
  return expectedBinding.addressColumnIds.every((columnId) => {
    return columnIds.has(columnId);
  });
}
