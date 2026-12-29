/**
 * Unit tests for `readStoredHeaders`, verifying trusted Parquet schema
 * introspection, SQL literal quoting, and header ordering.
 */

import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  SANITIZE_RAW_QUERY_ERRORS,
  TRUSTED_INTERNAL_SQL,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { readStoredHeaders } from "@/clients/DuckDbClient/readStoredHeaders/readStoredHeaders";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ILogger } from "@avandar/logger";
import type * as duckdb from "@duckdb/duckdb-wasm";

const DATASET_ID = "22222222-2222-4222-8222-222222222222";

function _createReadClient(
  rows: ReadonlyArray<Readonly<{ column_name: string }>>,
): {
  client: Pick<DuckDbClientOperations, "runRawQuery">;
  runRawQuery: ReturnType<typeof vi.fn>;
} {
  const runRawQuery = vi.fn(async () => {
    return { data: [...rows] };
  });
  return {
    client: createPartialDoubleForTest<
      Pick<DuckDbClientOperations, "runRawQuery">
    >({
      runRawQuery,
    }),
    runRawQuery,
  };
}

describe("readStoredHeaders", () => {
  it("runs trusted DESCRIBE on read_parquet using the active conn and lease", async () => {
    const conn = {} as duckdb.AsyncDuckDBConnection;
    const datasetDuckDbLease = {} as DatasetDuckDbLease;
    const { client, runRawQuery } = _createReadClient([
      { column_name: "street" },
      { column_name: "city" },
      { column_name: "notes" },
    ]);

    const headers = await readStoredHeaders({
      client,
      conn,
      tableName: DATASET_ID,
      datasetDuckDbLease,
    });

    expect(headers).toEqual(["street", "city", "notes"]);
    expect(runRawQuery).toHaveBeenCalledTimes(1);
    expect(runRawQuery).toHaveBeenCalledWith(
      `DESCRIBE SELECT * FROM read_parquet('${DATASET_ID}')`,
      {
        conn,
        datasetDuckDbLease,
        [TRUSTED_INTERNAL_SQL]: true,
      },
    );
  });

  it("escapes single quotes in the registered file name literal", async () => {
    const conn = {} as duckdb.AsyncDuckDBConnection;
    const datasetDuckDbLease = {} as DatasetDuckDbLease;
    const { client, runRawQuery } = _createReadClient([
      { column_name: "id" },
    ]);

    const headers = await readStoredHeaders({
      client,
      conn,
      tableName: "it's_file",
      datasetDuckDbLease,
    });

    expect(headers).toEqual(["id"]);
    expect(runRawQuery).toHaveBeenCalledWith(
      "DESCRIBE SELECT * FROM read_parquet('it''s_file')",
      {
        conn,
        datasetDuckDbLease,
        [TRUSTED_INTERNAL_SQL]: true,
      },
    );
  });

  it("returns an empty header list when DESCRIBE yields no columns", async () => {
    const conn = {} as duckdb.AsyncDuckDBConnection;
    const datasetDuckDbLease = {} as DatasetDuckDbLease;
    const { client } = _createReadClient([]);

    const headers = await readStoredHeaders({
      client,
      conn,
      tableName: DATASET_ID,
      datasetDuckDbLease,
    });

    expect(headers).toEqual([]);
  });

  it("passes SANITIZE_RAW_QUERY_ERRORS and redacts raw DuckDB markers when sanitizeErrors is true", async () => {
    const conn = createPartialDoubleForTest<duckdb.AsyncDuckDBConnection>({});
    const datasetDuckDbLease = createPartialDoubleForTest<DatasetDuckDbLease>({
      datasetIds: new Set([DATASET_ID]),
    });
    const { client, runRawQuery } = _createReadClient([
      { column_name: "street" },
    ]);

    const headers = await readStoredHeaders({
      client,
      conn,
      tableName: DATASET_ID,
      datasetDuckDbLease,
      sanitizeErrors: true,
    });

    expect(headers).toEqual(["street"]);
    expect(runRawQuery).toHaveBeenCalledWith(
      `DESCRIBE SELECT * FROM read_parquet('${DATASET_ID}')`,
      {
        conn,
        datasetDuckDbLease,
        [TRUSTED_INTERNAL_SQL]: true,
        [SANITIZE_RAW_QUERY_ERRORS]: true,
      },
    );

    const secretMarker = "SECRET_PARQUET_HEADER_MARKER_404";
    const loggerError = vi.fn();
    const loggerLog = vi.fn();
    const failingConn =
      createPartialDoubleForTest<duckdb.AsyncDuckDBConnection>({
        query: vi.fn(async () => {
          throw new Error(`IO Error near "${secretMarker}"`);
        }),
      });
    const baseClient = createPartialDoubleForTest<DuckDbClientOperations>({
      connect: vi.fn(async () => {
        return failingConn;
      }),
      closeConnection: vi.fn(async () => {}),
      logger: createPartialDoubleForTest<ILogger>({
        error: loggerError,
        log: loggerLog,
      }),
    });
    const rawQueryClient = createPartialDoubleForTest<
      Pick<DuckDbClientOperations, "runRawQuery">
    >({
      runRawQuery: async (
        queryString: string,
        options: RawQueryOptions = {},
      ) => {
        return await runDuckDbRawQuery({
          client: baseClient,
          queryString,
          options,
        });
      },
    });

    const caught = await readStoredHeaders({
      client: rawQueryClient,
      conn: failingConn,
      tableName: DATASET_ID,
      datasetDuckDbLease,
      sanitizeErrors: true,
    }).catch((error: unknown) => {
      return error;
    });

    expect(caught).toBeInstanceOf(Error);
    expect(String(caught)).not.toContain(secretMarker);
    const logged = JSON.stringify([
      ...loggerLog.mock.calls,
      ...loggerError.mock.calls,
    ]);
    expect(logged).not.toContain(secretMarker);
    expect(logged).not.toContain(DATASET_ID);
  });
});
