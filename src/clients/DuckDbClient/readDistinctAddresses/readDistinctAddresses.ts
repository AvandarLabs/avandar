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

function _toDistinctAddressRow(
  options: Readonly<{ row: UnknownRow; partCount: number }>,
): DistinctAddressRow {
  const { partCount, row } = options;
  if (
    typeof row.address_key !== "string" ||
    typeof row.address_text !== "string"
  ) {
    throw new Error("Expected string address key and text from DuckDB");
  }
  const parts = Array.from({ length: partCount }, (_unused, index) => {
    const rawPart = row[`part_${index}`];
    if (typeof rawPart === "string") {
      return rawPart;
    }
    return rawPart === null || rawPart === undefined ? "" : String(rawPart);
  });
  return {
    addressKey: row.address_key,
    addressText: row.address_text,
    parts,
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
    distinctSql,
    queryOptions,
  );
  const rowCountResult = await options.client.runRawQuery<{
    row_count: number | bigint;
  }>(rowCountSql, queryOptions);
  const partCount = options.addressColumnOriginalNames.length;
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
