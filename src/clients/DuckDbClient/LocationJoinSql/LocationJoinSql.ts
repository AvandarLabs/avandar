import { quoteSqlIdentifier, quoteSqlLiteral } from "@avandar/utils/sql";
import { buildAddressKeySql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressKeySql/buildAddressKeySql";
import type { DuckDbLocationJoin } from "@/clients/DuckDbClient/duckDbClientOperations";

const ADDRESS_KEY_HELPER_BASE = "__ava_address_key";

const LOOKUP_READ_CSV_OPTIONS = [
  "columns={'address_key': 'VARCHAR', 'latitude': 'DOUBLE', 'longitude': 'DOUBLE', 'location_match': 'VARCHAR'}",
  "delim=','",
  "quote='\"'",
  "escape='\"'",
  "header=true",
  "auto_detect=false",
  "nullstr=''",
  "encoding='utf-8'",
].join(", ");

type BuildJoinedSelectOptions = {
  sourceSql: string;
  projectionClauses: Readonly<{
    excludeClause: string;
    replaceClause: string;
  }>;
  lookupTableName: string;
  locationJoin: DuckDbLocationJoin;
  reservedNames: readonly string[];
};

function _pickUnusedHelperColumnName(
  reservedNames: readonly string[],
): string {
  const collidingLower = new Set(
    reservedNames
      .map((name) => {
        return name.toLowerCase();
      })
      .filter((name) => {
        return name.startsWith(ADDRESS_KEY_HELPER_BASE);
      }),
  );
  if (!collidingLower.has(ADDRESS_KEY_HELPER_BASE)) {
    return ADDRESS_KEY_HELPER_BASE;
  }
  const suffixOffset = Array.from({ length: collidingLower.size }).findIndex(
    (_unused, index) => {
      return !collidingLower.has(`${ADDRESS_KEY_HELPER_BASE}_${index + 2}`);
    },
  );
  const suffix =
    suffixOffset === -1 ? collidingLower.size + 2 : suffixOffset + 2;
  return `${ADDRESS_KEY_HELPER_BASE}_${suffix}`;
}

function _buildInnerSelectList(
  options: Readonly<{
    excludeClause: string;
    replaceClause: string;
    addressKeySql: string;
    quotedHelperColumn: string;
  }>,
): string {
  const trimmedExclude = options.excludeClause.trim();
  const trimmedReplace = options.replaceClause.trim();
  const starClause = trimmedExclude.length > 0 ? `* ${trimmedExclude}` : "*";
  const helperClause = `(${options.addressKeySql}) AS ${options.quotedHelperColumn}`;
  if (trimmedReplace.length === 0) {
    return `${starClause}, ${helperClause}`;
  }
  const normalizedReplace = trimmedReplace.startsWith(",")
    ? trimmedReplace
    : `, ${trimmedReplace}`;
  return `${starClause}, ${helperClause}${normalizedReplace}`;
}

function _buildInsertLookupRows(
  options: Readonly<{ lookupTableName: string; csvFileName: string }>,
): string {
  const quotedTable = quoteSqlIdentifier(options.lookupTableName);
  const quotedFile = quoteSqlLiteral(options.csvFileName);
  // Omit `new_line`: DuckDB-WASM's CSV reader hangs when `new_line` is set.
  // `SELECT DISTINCT ON (address_key)` defends one-row-per-key cardinality.
  return `INSERT INTO ${quotedTable} (address_key, latitude, longitude, location_match)
SELECT DISTINCT ON (address_key)
  address_key,
  latitude,
  longitude,
  location_match
FROM read_csv(${quotedFile}, ${LOOKUP_READ_CSV_OPTIONS})`;
}

function _buildJoinedSelect(
  options: Readonly<BuildJoinedSelectOptions>,
): string {
  const { outputColumnNames } = options.locationJoin;
  const helperColumnName = _pickUnusedHelperColumnName([
    ...options.reservedNames,
    outputColumnNames.latitude,
    outputColumnNames.longitude,
    outputColumnNames.locationMatch,
  ]);
  const quotedHelperColumn = quoteSqlIdentifier(helperColumnName);
  const quotedLookupTable = quoteSqlIdentifier(options.lookupTableName);
  const innerSelectList = _buildInnerSelectList({
    excludeClause: options.projectionClauses.excludeClause,
    replaceClause: options.projectionClauses.replaceClause,
    addressKeySql: options.locationJoin.addressKeySql,
    quotedHelperColumn,
  });

  // Evaluate the address key and stored-column projection inside the inner
  // subquery so every expression binds only to the stored relation. Drop only
  // the helper column in the outer SELECT and append the three lookup columns.
  return `SELECT
  __ava_rows.* EXCLUDE (${quotedHelperColumn}),
  __ava_geo.latitude AS ${quoteSqlIdentifier(outputColumnNames.latitude)},
  __ava_geo.longitude AS ${quoteSqlIdentifier(outputColumnNames.longitude)},
  __ava_geo.location_match AS ${quoteSqlIdentifier(outputColumnNames.locationMatch)}
FROM (
  SELECT ${innerSelectList}
  FROM ${options.sourceSql}
) AS __ava_rows
LEFT JOIN (
  SELECT DISTINCT ON (address_key)
    address_key,
    latitude,
    longitude,
    location_match
  FROM ${quotedLookupTable}
) AS __ava_geo
  ON __ava_rows.${quotedHelperColumn} = __ava_geo.address_key`;
}

/**
 * Builds the DuckDB SQL statements that materialize a dataset's private
 * found-location lookup table from a registered CSV file and left-join it onto
 * the dataset's public and row-numbered views.
 *
 * Used by the dataset load path so rows keep their stored-column address keys
 * across renames, casts, and dictionary conversions without exposing the
 * lookup table or internal helper key column.
 */
export const LocationJoinSql = {
  /**
   * Builds the DuckDB address-key expression from stored column names, quoting
   * each identifier before delegating to `buildAddressKeySql`.
   */
  buildRowAddressKeySql: (
    addressColumnOriginalNames: readonly string[],
  ): string => {
    return buildAddressKeySql(
      addressColumnOriginalNames.map((name) => {
        return quoteSqlIdentifier(name);
      }),
    );
  },

  /** Drops the private location lookup table if it already exists. */
  buildDropLookupTable: (lookupTableName: string): string => {
    return `DROP TABLE IF EXISTS ${quoteSqlIdentifier(lookupTableName)}`;
  },

  /** Creates the typed private lookup table for a dataset's found locations. */
  buildCreateLookupTable: (lookupTableName: string): string => {
    return `CREATE TABLE ${quoteSqlIdentifier(lookupTableName)} (address_key VARCHAR, latitude DOUBLE, longitude DOUBLE, location_match VARCHAR)`;
  },

  /**
   * Inserts deduplicated found-location rows from a registered CSV file into
   * the lookup table using explicit column types and RFC 4180 quoting.
   */
  buildInsertLookupRows: _buildInsertLookupRows,

  /**
   * Builds a view `SELECT` that computes the stored-row address key inside the
   * stored-file projection, excludes only that helper column, and left-joins
   * one lookup row per key under the three configured output aliases.
   */
  buildJoinedSelect: _buildJoinedSelect,
};
