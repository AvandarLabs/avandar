import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import { buildAddressPartSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressPartSql/buildAddressPartSql";
import { buildAddressTextSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressTextSql/buildAddressTextSql";

function _buildPartClauses(quotedColumns: readonly string[]): {
  partSelectSql: string;
  internalPartListSql: string;
  partOrderSql: string;
  outputPartSql: string;
} {
  const internalPartNames = quotedColumns.map((_columnSql, index) => {
    return `__ava_part_${index}`;
  });
  return {
    partSelectSql: quotedColumns
      .map((columnSql, index) => {
        return `${buildAddressPartSql(columnSql)} AS __ava_part_${index}`;
      })
      .join(",\n    "),
    internalPartListSql: internalPartNames.join(",\n    "),
    partOrderSql: internalPartNames
      .map((partName) => {
        return `${partName} ASC`;
      })
      .join(", "),
    outputPartSql: internalPartNames
      .map((partName, index) => {
        return `${partName} AS part_${index}`;
      })
      .join(",\n  "),
  };
}

function _buildDistinctAddresses(
  options: Readonly<{
    relationSql: string;
    addressColumnOriginalNames: readonly string[];
  }>,
): string {
  const quotedColumns = options.addressColumnOriginalNames.map((name) => {
    return quoteSqlIdentifier(name);
  });
  const addressKeySql = LocationJoinSql.buildRowAddressKeySql(
    options.addressColumnOriginalNames,
  );
  const addressTextSql = buildAddressTextSql(quotedColumns);
  const clauses = _buildPartClauses(quotedColumns);

  // Partition only non-null keys, count every row per key before keeping rank
  // 1, and order by text plus every part so text and parts come from one
  // deterministic representative row.
  return `WITH __ava_normalized AS (
  SELECT
    (${addressKeySql}) AS __ava_address_key,
    (${addressTextSql}) AS __ava_address_text,
    ${clauses.partSelectSql}
  FROM ${options.relationSql}
),
__ava_ranked AS (
  SELECT
    __ava_address_key,
    __ava_address_text,
    ${clauses.internalPartListSql},
    count(*) OVER (PARTITION BY __ava_address_key) AS __ava_row_count,
    row_number() OVER (
      PARTITION BY __ava_address_key
      ORDER BY __ava_address_text ASC, ${clauses.partOrderSql}
    ) AS __ava_row_rank
  FROM __ava_normalized
  WHERE __ava_address_key IS NOT NULL
)
SELECT
  __ava_address_key AS address_key,
  __ava_address_text AS address_text,
  ${clauses.outputPartSql},
  __ava_row_count AS row_count
FROM __ava_ranked
WHERE __ava_row_rank = 1
ORDER BY address_key ASC`;
}

/**
 * Builds the DuckDB SQL statements that collect distinct stored addresses and
 * exact physical row counts from a dataset's registered Parquet file.
 *
 * Used by `readDistinctAddresses` so address collection executes the exact
 * stored-column key expression that `LocationJoinSql` uses when joining found
 * locations back onto dataset views.
 */
export const AddressChainSql = {
  /**
   * Builds a `SELECT` returning one row per distinct non-blank `address_key`,
   * ordered by key, with deterministic representative `address_text`, one
   * positional `part_N` column per original address column, and exact
   * `row_count`.
   */
  buildDistinctAddresses: _buildDistinctAddresses,

  /** Counts every physical row in `relationSql`, including blank addresses. */
  buildRowCount: (relationSql: string): string => {
    return `SELECT count(*) AS row_count FROM ${relationSql}`;
  },
};
