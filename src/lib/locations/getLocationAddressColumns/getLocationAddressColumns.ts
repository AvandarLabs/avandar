import { isDefined, makeMap } from "@avandar/utils";

/** The address columns a dataset's location settings can still read. */
export type LocationAddressColumns<Column> = {
  /**
   * The settings' address columns still in the dataset, most specific first.
   */
  addressColumns: Column[];
  /** How many of the settings' address columns are no longer in the dataset. */
  missingColumnCount: number;
};

/**
 * Matches a dataset's location settings against its current columns. For
 * example, the dataset page lists the columns still read and warns when a
 * refresh removed one.
 *
 * Pass only a complete list of the dataset's columns. Anything less, such as
 * a list still loading, counts columns as missing that are not.
 */
export function getLocationAddressColumns<Column extends { id: string }>(
  options: Readonly<{
    addressColumnIds: readonly string[];
    columns: readonly Column[];
  }>,
): LocationAddressColumns<Column> {
  const { addressColumnIds, columns } = options;
  const columnsById = makeMap(columns, {
    keyFn: (column) => {
      return column.id;
    },
    valueFn: (column) => {
      return column;
    },
  });
  const addressColumns = addressColumnIds
    .map((columnId) => {
      return columnsById.get(columnId);
    })
    .filter(isDefined);
  return {
    addressColumns,
    missingColumnCount: addressColumnIds.length - addressColumns.length,
  };
}
