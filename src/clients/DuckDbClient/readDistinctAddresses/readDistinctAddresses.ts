import { quoteSqlLiteral } from "@avandar/utils/sql";
import { AddressChainSql } from "@/clients/DuckDbClient/AddressChainSql/AddressChainSql";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  SANITIZE_RAW_QUERY_ERRORS,
  TRUSTED_INTERNAL_SQL,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { AddressPartsRow } from "$/utils/geocoding/geocoding.types";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";

/**
 * One distinct non-blank address collected from a dataset's registered Parquet
 * file, paired with its exact physical row count. Consumed by location lookup
 * collection and review flows.
 */
export type DistinctAddressRow = AddressPartsRow & {
  rowCount: number;
};

/**
 * Distinct non-blank addresses and total physical row count (including blank
 * rows) read from a dataset's registered Parquet file. Returned by
 * `DuckDbClient.readDistinctAddresses`.
 */
export type DistinctAddresses = {
  addresses: DistinctAddressRow[];
  rowCount: number;
};

function _assertDatasetLease(
  lease: DatasetDuckDbLease | null | undefined,
): DatasetDuckDbLease {
  if (
    lease === undefined ||
    lease === null ||
    !(lease.datasetIds instanceof Set)
  ) {
    throw new Error("DuckDB distinct address read requires a dataset lease");
  }
  return lease;
}

function _toRowCount(value: unknown): number {
  if (typeof value !== "number" && typeof value !== "bigint") {
    throw new Error("Expected a non-negative integer row count from DuckDB");
  }
  const rowCount = Number(value);
  if (!Number.isSafeInteger(rowCount) || rowCount < 0) {
    throw new Error("Expected a non-negative integer row count from DuckDB");
  }
  return rowCount;
}

/**
 * Wraps the distinct address query so every text value starts with `~`.
 * Decoding Arrow text drops a byte order mark (U+FEFF) that starts a value, so
 * the prefix keeps a stored leading mark inside the value it belongs to.
 * `_decodeCollectionText` takes the prefix off again.
 */
function _buildCollectionTransferSql(
  options: Readonly<{ distinctSql: string; partCount: number }>,
): string {
  const { distinctSql, partCount } = options;
  const textColumnNames = [
    "address_key",
    "address_text",
    ...Array.from({ length: partCount }, (_unused, index) => {
      return `part_${index}`;
    }),
  ];
  const textSelectSql = textColumnNames
    .map((columnName) => {
      return `'~' || d.${columnName} AS ${columnName}`;
    })
    .join(",\n  ");
  return `SELECT
  ${textSelectSql},
  d.row_count
FROM (
${distinctSql}
) AS d
ORDER BY d.address_key`;
}

function _decodeCollectionText(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("~")) {
    throw new Error("Expected prefixed address text from DuckDB");
  }
  return value.slice(1);
}

function _toDistinctAddressRow(
  options: Readonly<{ row: UnknownRow; partCount: number }>,
): DistinctAddressRow {
  const { partCount, row } = options;
  return {
    addressKey: _decodeCollectionText(row.address_key),
    addressText: _decodeCollectionText(row.address_text),
    parts: Array.from({ length: partCount }, (_unused, index) => {
      return _decodeCollectionText(row[`part_${index}`]);
    }),
    rowCount: _toRowCount(row.row_count),
  };
}

async function _queryDistinctAddresses(
  options: Readonly<{
    client: DuckDbClientOperations;
    tableName: string;
    addressColumnOriginalNames: readonly string[];
    datasetDuckDbLease: DatasetDuckDbLease;
  }>,
): Promise<DistinctAddresses> {
  const partCount = options.addressColumnOriginalNames.length;
  const relationSql = `read_parquet(${quoteSqlLiteral(options.tableName)})`;
  const distinctSql = AddressChainSql.buildDistinctAddresses({
    relationSql,
    addressColumnOriginalNames: options.addressColumnOriginalNames,
  });
  const rowCountSql = AddressChainSql.buildRowCount(relationSql);
  const queryOptions = {
    datasetDuckDbLease: options.datasetDuckDbLease,
    returnType: "js" as const,
    [TRUSTED_INTERNAL_SQL]: true as const,
    [SANITIZE_RAW_QUERY_ERRORS]: true as const,
  };
  const distinctResult = await options.client.runRawQuery<UnknownRow>(
    _buildCollectionTransferSql({ distinctSql, partCount }),
    queryOptions,
  );
  const rowCountResult = await options.client.runRawQuery<{
    row_count: number | bigint;
  }>(rowCountSql, queryOptions);
  return {
    addresses: distinctResult.data.map((row) => {
      return _toDistinctAddressRow({ row, partCount });
    }),
    rowCount: _toRowCount(rowCountResult.data[0]?.row_count),
  };
}

/**
 * Reads every distinct non-blank stored address and exact physical row count
 * directly from a dataset's registered Parquet file under its DuckDB lease.
 *
 * Used by the location lookup pipeline to collect normalized address keys and
 * positional parts without reading public or raw views or normalizing in JS.
 */
export async function readDistinctAddresses(
  options: Readonly<{
    client: DuckDbClientOperations;
    tableName: string;
    addressColumnOriginalNames: readonly string[];
    datasetDuckDbLease: DatasetDuckDbLease;
  }>,
): Promise<DistinctAddresses> {
  const validatedLease = _assertDatasetLease(options.datasetDuckDbLease);
  return await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: [options.tableName],
    lease: validatedLease,
    operation: async (datasetDuckDbLease) => {
      DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([
        options.tableName,
      ]);
      return await _queryDistinctAddresses({
        client: options.client,
        tableName: options.tableName,
        addressColumnOriginalNames: options.addressColumnOriginalNames,
        datasetDuckDbLease,
      });
    },
  });
}
