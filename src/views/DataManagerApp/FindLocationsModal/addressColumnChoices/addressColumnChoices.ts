import { MAX_ADDRESS_COLUMNS } from "$/utils/geocoding/geocoding.constants";
import { getStoredDatasetColumns } from "@/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns";
import type { SavedAddressSettings } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

/**
 * Words that mark a column as an address part, grouped from most to least
 * specific. A column takes the rank of the first group holding one of its
 * name's words.
 */
const ADDRESS_WORD_RANKS: ReadonlyArray<readonly string[]> = [
  ["address", "direccion", "calle", "street", "streetaddress"],
  ["postal", "zip", "zipcode", "postcode", "postalcode"],
  ["distrito", "district"],
  ["city", "ciudad"],
  ["province", "provincia", "departamento", "state"],
  ["region"],
];

function _nameWords(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((word) => {
      return word.length > 0;
    });
}

function _addressRank(column: DatasetColumn.T): number | undefined {
  const words = new Set(_nameWords(column.name));
  const rank = ADDRESS_WORD_RANKS.findIndex((rankWords) => {
    return rankWords.some((word) => {
      return words.has(word);
    });
  });
  return rank === -1 ? undefined : rank;
}

/**
 * The columns a person can pick as address parts, in stored order. Starts
 * from `getStoredDatasetColumns`, which leaves out the three columns saved
 * settings fill (latitude, longitude, and location_match), then leaves out
 * a dictionary's keep-original copies.
 */
export function listAddressColumnChoices(options: {
  columns: readonly DatasetColumn.T[];
  saved: SavedAddressSettings | undefined;
}): DatasetColumn.T[] {
  return getStoredDatasetColumns({
    columns: options.columns,
    binding: options.saved,
  })
    .filter((column) => {
      return column.dictionaryBindingId === undefined;
    })
    .toSorted((first, second) => {
      return first.columnIdx - second.columnIdx;
    });
}

/**
 * Guesses the address columns from their names, most specific first: for
 * example street, then district, then city. Whole words are matched after
 * accents are removed, so "Dirección" matches and "statement" does not.
 * Keeps at most six.
 */
export function preselectAddressColumns(
  choices: readonly DatasetColumn.T[],
): DatasetColumn.T[] {
  return choices
    .flatMap((column) => {
      const rank = _addressRank(column);
      return rank === undefined ? [] : [{ column, rank }];
    })
    .toSorted((first, second) => {
      return first.rank - second.rank || first.column.columnIdx - second.column.columnIdx;
    })
    .slice(0, MAX_ADDRESS_COLUMNS)
    .map((entry) => {
      return entry.column;
    });
}

/** The stored names of the given columns, in the given order. */
export function columnIdsToOriginalNames(options: {
  columnIds: readonly DatasetColumn.Id[];
  columns: readonly DatasetColumn.T[];
}): string[] {
  const columnsById = new Map(
    options.columns.map((column) => {
      return [column.id, column] as const;
    }),
  );
  return options.columnIds.flatMap((columnId) => {
    const column = columnsById.get(columnId);
    return column === undefined ? [] : [column.originalName];
  });
}
