/**
 * Unit tests for `readDistinctAddresses` and its wiring on
 * `createDuckDbParquetMethods`, verifying trusted sensitive file reads, lease
 * and workspace table enforcement, SQL quoting without params interpolation,
 * numeric counts, positional parts, and error redaction.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AddressChainSql } from "@/clients/DuckDbClient/AddressChainSql/AddressChainSql";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { createDuckDbParquetMethods } from "@/clients/DuckDbClient/duckDbClientMethods";
import {
  SANITIZE_RAW_QUERY_ERRORS,
  TRUSTED_INTERNAL_SQL,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { readDistinctAddresses } from "@/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  DatasetDuckDbLease,
  PublicSnapshotDuckDbOwner,
} from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DistinctAddresses } from "@/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses";
import type { ILogger } from "@avandar/logger";
import type { AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

const DATASET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const OTHER_DATASET_ID = "33333333-3333-4333-8333-333333333333" as Dataset.Id;
const PUBLIC_OWNER: PublicSnapshotDuckDbOwner = {
  bucket: "published",
  dashboardId: "11111111-1111-4111-8111-111111111111" as Dashboard.Id,
  snapshotRevision: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
};

function _createStubClient(
  responses: ReadonlyArray<ReadonlyArray<Readonly<Record<string, unknown>>>>,
) {
  const runRawQuery = vi.fn();
  responses.forEach((rows) => {
    runRawQuery.mockResolvedValueOnce({ data: rows });
  });
  return {
    client: createPartialDoubleForTest<DuckDbClientOperations>({ runRawQuery }),
    runRawQuery,
  };
}

/** The row DuckDB returns for `address`, with every text field prefixed. */
function _makeRawRow(
  address: Readonly<DistinctAddresses["addresses"][number]>,
): Record<string, unknown> {
  return {
    address_key: `~${address.addressKey}`,
    address_text: `~${address.addressText}`,
    ...Object.fromEntries(
      address.parts.map((part, index) => {
        return [`part_${index}`, `~${part}`];
      }),
    ),
    row_count: BigInt(address.rowCount),
  };
}

function _makeArrowTable(
  rows: ReadonlyArray<Readonly<Record<string, unknown>>>,
) {
  return {
    schema: { fields: [] },
    toArray: () => {
      return rows.map((row) => {
        return {
          toJSON: () => {
            return { ...row };
          },
        };
      });
    },
  };
}

function _createRawQueryClient(queryImpl: ReturnType<typeof vi.fn>) {
  const loggerError = vi.fn();
  const loggerLog = vi.fn();
  const conn = createPartialDoubleForTest<AsyncDuckDBConnection>({
    query: queryImpl,
  });
  const baseClient = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: vi.fn(async () => {
      return conn;
    }),
    closeConnection: vi.fn(async () => {}),
    logger: createPartialDoubleForTest<ILogger>({
      error: loggerError,
      log: loggerLog,
    }),
  });
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    runRawQuery: async (queryString: string, options: RawQueryOptions = {}) => {
      return await runDuckDbRawQuery({
        client: baseClient,
        queryString,
        options,
      });
    },
  });
  return { client, loggerError, loggerLog };
}

async function _readWithLease(
  options: Readonly<{
    client: DuckDbClientOperations;
    tableName?: string;
    addressColumnOriginalNames: readonly string[];
    leaseDatasetIds?: readonly string[];
  }>,
): Promise<DistinctAddresses> {
  const { tableName = DATASET_ID } = options;
  return await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: options.leaseDatasetIds ?? [tableName],
    operation: async (datasetDuckDbLease) => {
      return await readDistinctAddresses({
        client: options.client,
        tableName,
        addressColumnOriginalNames: options.addressColumnOriginalNames,
        datasetDuckDbLease,
      });
    },
  });
}

/** Coordinator state is module-wide and can outlive the file that set it. */
function _resetDatasetState(): void {
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_ID);
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(OTHER_DATASET_ID);
}

beforeEach(_resetDatasetState);
afterEach(_resetDatasetState);

describe("readDistinctAddresses", () => {
  it("runs two trusted sensitive reads of the registered file with one lease, numeric counts, and positional parts", async () => {
    const addresses = [
      {
        addressKey: "12, main st, york",
        addressText: "  12, MaIN St, YORK  ",
        parts: ["12", "MaIN St", "YORK"],
        rowCount: 2,
      },
      {
        addressKey: "york",
        addressText: "York",
        parts: ["", "", "York"],
        rowCount: 1,
      },
    ];
    const { client, runRawQuery } = _createStubClient([
      addresses.map(_makeRawRow),
      [{ row_count: 6n }],
    ]);

    const result = await _readWithLease({
      client,
      addressColumnOriginalNames: ["house_number", "street", "city"],
    });

    expect(result).toEqual({ addresses, rowCount: 6 });
    expect(typeof result.rowCount).toBe("number");
    expect(typeof result.addresses[0]?.rowCount).toBe("number");
    expect(runRawQuery).toHaveBeenCalledTimes(2);

    const relationSql = `read_parquet('${DATASET_ID}')`;
    const distinctSql = AddressChainSql.buildDistinctAddresses({
      relationSql,
      addressColumnOriginalNames: ["house_number", "street", "city"],
    });
    expect(runRawQuery.mock.calls[0]?.[0]).toBe(`SELECT
  '~' || d.address_key AS address_key,
  '~' || d.address_text AS address_text,
  '~' || d.part_0 AS part_0,
  '~' || d.part_1 AS part_1,
  '~' || d.part_2 AS part_2,
  d.row_count
FROM (
${distinctSql}
) AS d
ORDER BY d.address_key`);
    expect(runRawQuery.mock.calls[1]?.[0]).toBe(
      AddressChainSql.buildRowCount(relationSql),
    );
    const firstOpts = runRawQuery.mock.calls[0]?.[1] as RawQueryOptions;
    const secondOpts = runRawQuery.mock.calls[1]?.[1] as RawQueryOptions;
    expect(firstOpts.datasetDuckDbLease).toBeDefined();
    expect(secondOpts.datasetDuckDbLease).toBe(firstOpts.datasetDuckDbLease);
    [firstOpts, secondOpts].forEach((queryOptions) => {
      expect(queryOptions[TRUSTED_INTERNAL_SQL]).toBe(true);
      expect(queryOptions[SANITIZE_RAW_QUERY_ERRORS]).toBe(true);
      expect(queryOptions.params).toBeUndefined();
      expect(queryOptions.datasetTableReadMode).toBeUndefined();
    });
    runRawQuery.mock.calls.forEach((call) => {
      const sql = String(call[0]);
      expect(sql).toContain(relationSql);
      expect(sql).not.toContain(`FROM "${DATASET_ID}"`);
      expect(sql).not.toContain("ava_raw_");
      expect(sql).not.toContain("ava_rows_");
    });
  });

  it("returns leading tildes, repeated byte order marks and empty parts unchanged", async () => {
    const addresses = ["~Alpha", "\uFEFF\uFEFFAlpha"].map((text) => {
      return {
        addressKey: text.toLowerCase(),
        addressText: text,
        parts: [text, ""],
        rowCount: 1,
      };
    });
    const { client } = _createStubClient([
      addresses.map(_makeRawRow),
      [{ row_count: 2n }],
    ]);

    const result = await _readWithLease({
      client,
      addressColumnOriginalNames: ["street", "city"],
    });

    expect(result.addresses).toEqual(addresses);
  });

  it.each(["address_key", "address_text", "part_0"])(
    "rejects an unprefixed or non-string %s without exposing its value",
    async (fieldName) => {
      const validRow = {
        address_key: "~alpha",
        address_text: "~Alpha",
        part_0: "~Alpha",
        row_count: 1n,
      };
      const reads = ["PRIVATE_UNPREFIXED", 99_887_766, null].map((value) => {
        const rawRows = [{ ...validRow, [fieldName]: value }];
        return _readWithLease({
          client: _createStubClient([rawRows, [{ row_count: 1n }]]).client,
          addressColumnOriginalNames: ["street"],
        }).catch(String);
      });

      expect(new Set(await Promise.all(reads))).toEqual(
        new Set(["Error: Expected prefixed address text from DuckDB"]),
      );
    },
  );

  it("quotes hostile file and column names without params interpolation", async () => {
    const hostileTable = "it's_$tableName$";
    const { client, runRawQuery } = _createStubClient([
      [],
      [{ row_count: 0n }],
    ]);

    const result = await _readWithLease({
      client,
      tableName: hostileTable,
      addressColumnOriginalNames: ['Street "A" $col$', "city"],
    });

    expect(result).toEqual({ addresses: [], rowCount: 0 });
    const distinctSql = String(runRawQuery.mock.calls[0]?.[0]);
    expect(distinctSql).toContain("read_parquet('it''s_$tableName$')");
    expect(distinctSql).toContain('"Street ""A"" $col$"');
    expect(runRawQuery.mock.calls[1]?.[0]).toBe(
      "SELECT count(*) AS row_count FROM read_parquet('it''s_$tableName$')",
    );
    expect(runRawQuery.mock.calls[0]?.[1]?.params).toBeUndefined();
    expect(runRawQuery.mock.calls[1]?.[1]?.params).toBeUndefined();
  });

  it("rejects before SQL when the lease is missing, insufficient, public, or invalid", async () => {
    const { client, runRawQuery } = _createStubClient([]);
    const baseRead = {
      client,
      tableName: DATASET_ID,
      addressColumnOriginalNames: ["street"],
    };
    const missingLeaseInput =
      createPartialDoubleForTest<Parameters<typeof readDistinctAddresses>[0]>(
        baseRead,
      );
    const nullLeaseInput = createPartialDoubleForTest<
      Parameters<typeof readDistinctAddresses>[0]
    >({ ...baseRead, datasetDuckDbLease: null });
    await expect(readDistinctAddresses(missingLeaseInput)).rejects.toThrow(
      /requires a dataset lease/i,
    );
    await expect(readDistinctAddresses(nullLeaseInput)).rejects.toThrow(
      /requires a dataset lease/i,
    );
    await expect(
      _readWithLease({ ...baseRead, leaseDatasetIds: [OTHER_DATASET_ID] }),
    ).rejects.toThrow(/insufficient dataset lease/i);

    DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
      datasetId: DATASET_ID,
      owner: PUBLIC_OWNER,
    });
    await expect(_readWithLease(baseRead)).rejects.toThrow(/public table/i);

    DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(DATASET_ID);
    await expect(_readWithLease(baseRead)).rejects.toThrow(/invalid table/i);
    expect(runRawQuery).not.toHaveBeenCalled();

    DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_ID);
    const malformed = _createStubClient([[], [{}]]);
    await expect(
      _readWithLease({ ...baseRead, client: malformed.client }),
    ).rejects.toThrow(/non-negative integer row count/i);
  });

  it("exposes readDistinctAddresses through createDuckDbParquetMethods", async () => {
    const address = {
      addressKey: "york",
      addressText: "York",
      parts: ["", "York"],
      rowCount: 1,
    };
    const { client, runRawQuery } = _createStubClient([
      [{ ..._makeRawRow(address), row_count: 1 }],
      [{ row_count: 2 }],
    ]);
    const parquetMethods = createDuckDbParquetMethods(() => {
      return client;
    });

    const result =
      await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_ID],
        operation: async (datasetDuckDbLease: DatasetDuckDbLease) => {
          return await parquetMethods.readDistinctAddresses({
            tableName: DATASET_ID,
            addressColumnOriginalNames: ["street", "city"],
            datasetDuckDbLease,
          });
        },
      });

    expect(result).toEqual({ addresses: [address], rowCount: 2 });
    expect(runRawQuery).toHaveBeenCalledTimes(2);
  });

  it("passes runDuckDbRawQuery analyzer checks and redacts sensitive engine diagnostics", async () => {
    const address = {
      addressKey: "12, main st",
      addressText: "12, Main St",
      parts: ["12", "Main St"],
      rowCount: 2,
    };
    const okQuery = vi
      .fn()
      .mockResolvedValueOnce(_makeArrowTable([_makeRawRow(address)]))
      .mockResolvedValueOnce(_makeArrowTable([{ row_count: 3n }]));
    const okHarness = _createRawQueryClient(okQuery);

    const okResult = await _readWithLease({
      client: okHarness.client,
      addressColumnOriginalNames: ["house_number", "street"],
    });
    expect(okResult).toEqual({ addresses: [address], rowCount: 3 });

    const secretMarker = "PRIVATE_99_MAIN_ST_YORK";
    const failHarness = _createRawQueryClient(
      vi.fn(async () => {
        throw new Error(`Binder Error near "${secretMarker}"`);
      }),
    );
    const caughtError = await _readWithLease({
      client: failHarness.client,
      addressColumnOriginalNames: ["house_number", "street"],
    }).catch((error: unknown) => {
      return error;
    });

    expect(caughtError).toBeInstanceOf(Error);
    expect(String(caughtError)).not.toContain(secretMarker);
    const loggedText = JSON.stringify([
      ...failHarness.loggerLog.mock.calls,
      ...failHarness.loggerError.mock.calls,
    ]);
    expect(loggedText).not.toContain(secretMarker);
    expect(loggedText).not.toContain(DATASET_ID);
  });
});
