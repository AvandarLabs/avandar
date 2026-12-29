import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  SANITIZE_RAW_QUERY_ERRORS,
  TRUSTED_INTERNAL_SQL,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { Logger } from "@/utils/Logger";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PublicSnapshotDuckDbOwner } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ILogger } from "@avandar/logger";
import type { AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

it("closes a connection that opens after its query was cancelled", async () => {
  const connectionOpened = Promise.withResolvers<AsyncDuckDBConnection>();
  const controller = new AbortController();
  const closeConnection = vi.fn();
  const client: DuckDbClientOperations = {
    connect: vi.fn(() => {
      return connectionOpened.promise;
    }),
    closeConnection,
    logger: Logger,
    ensureExcel: vi.fn(),
    dropTableViewAndFile: vi.fn(),
    exportTableAsParquet: vi.fn(),
    getDb: vi.fn(),
    getTableRowCount: vi.fn(),
    getTableSchema: vi.fn(),
    loadParquet: vi.fn(),
    runRawQuery: vi.fn(),
    runStructuredQuery: vi.fn(),
  };
  const query = runDuckDbRawQuery({
    client,
    queryString: "SELECT 1",
    options: { signal: controller.signal },
  });
  await vi.waitFor(() => {
    expect(client.connect).toHaveBeenCalled();
  });
  const connection = { query: vi.fn() };

  controller.abort();
  connectionOpened.resolve(
    createPartialDoubleForTest<AsyncDuckDBConnection>(connection),
  );

  await expect(query).rejects.toMatchObject({ name: "AbortError" });
  expect(closeConnection).toHaveBeenCalledExactlyOnceWith(connection);
  expect(connection.query).not.toHaveBeenCalled();
});

it("cancels a pending SQL query before releasing its connection", async () => {
  const controller = new AbortController();
  const pending = Promise.withResolvers<never>();
  const cancellation = Promise.withResolvers<boolean>();
  const connection = {
    query: vi.fn(() => {
      return pending.promise;
    }),
    send: vi.fn(() => {
      return pending.promise;
    }),
    cancelSent: vi.fn(async () => {
      pending.reject(new Error("query was canceled"));
      return cancellation.promise;
    }),
  };
  const closeConnection = vi.fn();
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => {
      return createPartialDoubleForTest<AsyncDuckDBConnection>(connection);
    },
    closeConnection,
    logger: Logger,
  });
  const query = runDuckDbRawQuery({
    client,
    queryString: "SELECT 1",
    options: { signal: controller.signal },
  });
  const outcome = query.catch((error: unknown) => {
    return error;
  });
  await vi.waitFor(() => {
    return expect(
      connection.send.mock.calls.length + connection.query.mock.calls.length,
    ).toBe(1);
  });
  controller.abort();
  try {
    // Let the rejected query reach cleanup while cancelSent is still pending.
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(connection.send).toHaveBeenCalledWith("SELECT 1");
    expect(connection.cancelSent).toHaveBeenCalledOnce();
    expect(connection.query).not.toHaveBeenCalled();
    expect(closeConnection).not.toHaveBeenCalled();
  } finally {
    cancellation.resolve(true);
    pending.reject(new Error("query was canceled"));
    await outcome;
  }
  expect(await outcome).toMatchObject({ name: "AbortError" });
  expect(closeConnection).toHaveBeenCalledOnce();
});

const SENSITIVE_DATASET_ID =
  "44444444-4444-4444-8444-444444444444" as Dataset.Id;
const OTHER_DATASET_ID = "55555555-5555-4555-8555-555555555555" as Dataset.Id;
const SNAPSHOT_OWNER: PublicSnapshotDuckDbOwner = {
  bucket: "published",
  dashboardId: "11111111-1111-4111-8111-111111111111" as Dashboard.Id,
  snapshotRevision: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

function _createCapturingClient(
  queryImpl: ReturnType<typeof vi.fn>,
): Readonly<{
  client: DuckDbClientOperations;
  loggerError: ReturnType<typeof vi.fn>;
  loggerLog: ReturnType<typeof vi.fn>;
}> {
  const loggerError = vi.fn();
  const loggerLog = vi.fn();
  const conn = createPartialDoubleForTest<AsyncDuckDBConnection>({
    query: queryImpl,
  });
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: vi.fn(async () => {
      return conn;
    }),
    closeConnection: vi.fn(async () => {}),
    logger: createPartialDoubleForTest<ILogger>({
      error: loggerError,
      log: loggerLog,
    }),
  });
  return { client, loggerError, loggerLog };
}

function _stringifyLogArgs(calls: readonly unknown[][]): string {
  return calls
    .map((args) => {
      return args
        .map((arg) => {
          return arg instanceof Error
            ? `${arg.message} ${arg.stack ?? ""}`
            : JSON.stringify(arg);
        })
        .join(" ");
    })
    .join("\n");
}

afterEach(() => {
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(
    SENSITIVE_DATASET_ID,
  );
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(OTHER_DATASET_ID);
});

describe("runDuckDbRawQuery sensitive diagnostics and trust boundary", () => {
  it("sanitizes caught DuckDB errors before logging and rejecting when SANITIZE_RAW_QUERY_ERRORS is set", async () => {
    const marker = "PRIVATE_STREET_9912_QUITO";
    const queryImpl = vi.fn(async () => {
      throw new Error(`Binder Error near "${marker}"`);
    });
    const { client, loggerError, loggerLog } =
      _createCapturingClient(queryImpl);

    let caughtError: unknown;
    try {
      await runDuckDbRawQuery({
        client,
        queryString: `SELECT * FROM "${SENSITIVE_DATASET_ID}"`,
        options: { [SANITIZE_RAW_QUERY_ERRORS]: true },
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect(String(caughtError)).not.toContain(marker);
    expect(loggerError).toHaveBeenCalledOnce();
    expect(
      _stringifyLogArgs([...loggerError.mock.calls, ...loggerLog.mock.calls]),
    ).not.toContain(marker);
    expect(_stringifyLogArgs(loggerLog.mock.calls)).not.toContain(
      SENSITIVE_DATASET_ID,
    );
  });

  it("keeps ordinary error logging and error messages intact when SANITIZE_RAW_QUERY_ERRORS is unset", async () => {
    const rawError = new Error("ordinary binder diagnostic");
    const queryImpl = vi.fn(async () => {
      throw rawError;
    });
    const { client, loggerError } = _createCapturingClient(queryImpl);

    await expect(
      runDuckDbRawQuery({
        client,
        queryString: `SELECT * FROM "${SENSITIVE_DATASET_ID}"`,
        options: {},
      }),
    ).rejects.toBe(rawError);
    expect(loggerError).toHaveBeenCalledWith(rawError, {
      executedQueryString: `SELECT * FROM "${SENSITIVE_DATASET_ID}"`,
      templatedQueryString: `SELECT * FROM "${SENSITIVE_DATASET_ID}"`,
    });
  });

  it("never permits user SQL or relaxes access checks through internal trust or sanitization symbols", async () => {
    const queryImpl = vi.fn();
    const { client } = _createCapturingClient(queryImpl);
    const lookupSql = `SELECT * FROM "ava_geo_${SENSITIVE_DATASET_ID}"`;

    await expect(
      runDuckDbRawQuery({ client, queryString: lookupSql, options: {} }),
    ).rejects.toThrow(/uninspectable-source/);

    await expect(
      runDuckDbRawQuery({
        client,
        queryString: lookupSql,
        options: { [SANITIZE_RAW_QUERY_ERRORS]: true },
      }),
    ).rejects.toThrow(/uninspectable-source/);

    await expect(
      runDuckDbRawQuery({
        client,
        queryString: "PRAGMA version",
        options: {
          [TRUSTED_INTERNAL_SQL]: true,
          [SANITIZE_RAW_QUERY_ERRORS]: true,
        },
      }),
    ).rejects.toThrow(/unsupported-syntax/);

    await expect(
      runDuckDbRawQuery({
        client,
        queryString: "SELECT (1",
        options: { [TRUSTED_INTERNAL_SQL]: true },
      }),
    ).rejects.toThrow(/invalid-sql/);

    await expect(
      runDuckDbRawQuery({
        client,
        queryString: lookupSql,
        options: {
          datasetTableReadMode: "public",
          publicSnapshotDuckDbOwner: SNAPSHOT_OWNER,
          [TRUSTED_INTERNAL_SQL]: true,
          [SANITIZE_RAW_QUERY_ERRORS]: true,
        },
      }),
    ).rejects.toThrow(/uninspectable-source/);

    DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(
      SENSITIVE_DATASET_ID,
    );
    await expect(
      runDuckDbRawQuery({
        client,
        queryString: `SELECT * FROM "${SENSITIVE_DATASET_ID}"`,
        options: {
          [TRUSTED_INTERNAL_SQL]: true,
          [SANITIZE_RAW_QUERY_ERRORS]: true,
        },
      }),
    ).rejects.toThrow(/invalid table/i);

    DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(
      SENSITIVE_DATASET_ID,
    );
    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [OTHER_DATASET_ID],
      operation: async (otherLease) => {
        await expect(
          runDuckDbRawQuery({
            client,
            queryString: `SELECT * FROM "${SENSITIVE_DATASET_ID}"`,
            options: {
              datasetDuckDbLease: otherLease,
              [TRUSTED_INTERNAL_SQL]: true,
              [SANITIZE_RAW_QUERY_ERRORS]: true,
            },
          }),
        ).rejects.toThrow(/insufficient dataset lease/i);
      },
    });

    expect(queryImpl).not.toHaveBeenCalled();
  });
});
