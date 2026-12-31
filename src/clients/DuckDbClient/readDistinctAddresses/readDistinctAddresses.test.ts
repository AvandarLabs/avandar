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

type StubClientResult = {
  client: DuckDbClientOperations;
  runRawQuery: ReturnType<typeof vi.fn>;
};

function _createStubClient(
  responses: ReadonlyArray<ReadonlyArray<Readonly<Record<string, unknown>>>>,
): StubClientResult {
  let callIndex = 0;
  const runRawQuery = vi.fn(async () => {
    const rows = responses[callIndex] ?? [];
    callIndex += 1;
    return {
      data: rows.map((row) => {
        return { ...row };
      }),
    };
  });
  return {
    client: createPartialDoubleForTest<DuckDbClientOperations>({ runRawQuery }),
    runRawQuery,
  };
}

function _makeArrowTable(
  rows: ReadonlyArray<Readonly<Record<string, unknown>>>,
): Readonly<{
  schema: Readonly<{ fields: readonly unknown[] }>;
  toArray: () => Array<{ toJSON: () => Record<string, unknown> }>;
}> {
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

function _createRawQueryClient(queryImpl: ReturnType<typeof vi.fn>): Readonly<{
  client: DuckDbClientOperations;
  loggerError: ReturnType<typeof vi.fn>;
  loggerLog: ReturnType<typeof vi.fn>;
}> {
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
    tableName: string;
    addressColumnOriginalNames: readonly string[];
    leaseDatasetIds?: readonly string[];
  }>,
): Promise<DistinctAddresses> {
  return await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: options.leaseDatasetIds ?? [options.tableName],
    operation: async (datasetDuckDbLease) => {
      return await readDistinctAddresses({
        client: options.client,
        tableName: options.tableName,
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
    const { client, runRawQuery } = _createStubClient([
      [
        {
          address_key: "12, main st, york",
          address_text: "  12, MaIN St, YORK  ",
          part_0: "12",
          part_1: "MaIN St",
          part_2: "YORK",
          row_count: 2n,
        },
        {
          address_key: "york",
          address_text: "York",
          part_0: "",
          part_1: "",
          part_2: "York",
          row_count: 1n,
        },
      ],
      [{ row_count: 6n }],
    ]);

    const result = await _readWithLease({
      client,
      tableName: DATASET_ID,
      addressColumnOriginalNames: ["house_number", "street", "city"],
    });

    expect(result).toEqual({
      addresses: [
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
      ],
      rowCount: 6,
    });
    expect(typeof result.rowCount).toBe("number");
    expect(typeof result.addresses[0]?.rowCount).toBe("number");
    expect(runRawQuery).toHaveBeenCalledTimes(2);

    const relationSql = `read_parquet('${DATASET_ID}')`;
    expect(runRawQuery.mock.calls[0]?.[0]).toBe(
      AddressChainSql.buildDistinctAddresses({
        relationSql,
        addressColumnOriginalNames: ["house_number", "street", "city"],
      }),
    );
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
    const { client, runRawQuery } = _createStubClient([
      [
        {
          address_key: "york",
          address_text: "York",
          part_0: "",
          part_1: "York",
          row_count: 1,
        },
      ],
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

    expect(result).toEqual({
      addresses: [
        {
          addressKey: "york",
          addressText: "York",
          parts: ["", "York"],
          rowCount: 1,
        },
      ],
      rowCount: 2,
    });
    expect(runRawQuery).toHaveBeenCalledTimes(2);
  });

  it("passes runDuckDbRawQuery analyzer checks and redacts sensitive engine diagnostics", async () => {
    const okQuery = vi
      .fn()
      .mockResolvedValueOnce(
        _makeArrowTable([
          {
            address_key: "12, main st",
            address_text: "12, Main St",
            part_0: "12",
            part_1: "Main St",
            row_count: 2n,
          },
        ]),
      )
      .mockResolvedValueOnce(_makeArrowTable([{ row_count: 3n }]));
    const okHarness = _createRawQueryClient(okQuery);

    const okResult = await _readWithLease({
      client: okHarness.client,
      tableName: DATASET_ID,
      addressColumnOriginalNames: ["house_number", "street"],
    });
    expect(okResult).toEqual({
      addresses: [
        {
          addressKey: "12, main st",
          addressText: "12, Main St",
          parts: ["12", "Main St"],
          rowCount: 2,
        },
      ],
      rowCount: 3,
    });

    const secretMarker = "PRIVATE_99_MAIN_ST_YORK";
    const failHarness = _createRawQueryClient(
      vi.fn(async () => {
        throw new Error(`Binder Error near "${secretMarker}"`);
      }),
    );
    const caughtError = await _readWithLease({
      client: failHarness.client,
      tableName: DATASET_ID,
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
