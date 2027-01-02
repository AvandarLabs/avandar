/**
 * Real Node DuckDB adapter wiring `QueryMediator`, `loadParquetIntoDuckDb`,
 * and `dropDuckDbTableViewAndFile` to an in-memory `@duckdb/node-api`
 * instance backed by a temporary file directory.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { MIMEType } from "@avandar/utils";
import { quoteSqlIdentifier, quoteSqlLiteral } from "@avandar/utils/sql";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { PRESERVE_LOCATION_LOOKUP_FOR_RELOAD } from "@/clients/DuckDbClient/duckDbClientOperations";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { getQueryStringFromParams } from "@/clients/DuckDbClient/duckDbSqlText";
import { dropDuckDbTableViewAndFile } from "@/clients/DuckDbClient/duckDbTableIntrospection";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  DuckDbLoadParquetOptions,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ILogger } from "@avandar/logger";
import type { DuckDBConnection } from "@duckdb/node-api";

type DropTableOptions = Readonly<{
  tableOrViewName: string;
  datasetDuckDbLease?: DatasetDuckDbLease;
  [PRESERVE_LOCATION_LOOKUP_FOR_RELOAD]?: true;
}>;

/** Live Node DuckDB harness implementing the `DuckDbClient` query surface. */
export type NodeDuckDbHarness = Readonly<{
  connection: DuckDBConnection;
  dir: string;
  readRows: (sql: string) => Promise<Array<Record<string, unknown>>>;
  writeParquetBlobFromSql: (sql: string) => Promise<Blob>;
  describeParquetBlob: (blob: Blob) => Promise<string[]>;
  countParquetBlobRows: (blob: Blob) => Promise<number>;
  getTableOrViewNames: () => Promise<string[]>;
  loadParquet: (
    options: Readonly<DuckDbLoadParquetOptions>,
  ) => Promise<unknown>;
  dropTableViewAndFile: (options: DropTableOptions) => Promise<void>;
  projectParquetBlob: (
    options: Readonly<{ columns: readonly string[]; parquetBlob: Blob }>,
  ) => Promise<Blob>;
  runRawQuery: (
    queryString: string,
    options?: RawQueryOptions,
  ) => Promise<unknown>;
  cleanup: () => void;
}>;

async function _readDuckDbRows(
  options: Readonly<{ connection: DuckDBConnection; sql: string }>,
): Promise<Array<Record<string, unknown>>> {
  return (await options.connection.runAndReadAll(options.sql)).getRowObjects();
}

async function _listRelations(
  options: Readonly<{
    connection: DuckDBConnection;
    tableType: "BASE TABLE" | "VIEW";
  }>,
): Promise<string[]> {
  const rows = await _readDuckDbRows({
    connection: options.connection,
    sql: [
      "SELECT table_name FROM information_schema.tables",
      `WHERE table_schema = 'main' AND table_type = '${options.tableType}'`,
    ].join(" "),
  });
  return rows.map((row) => {
    return String(row.table_name);
  });
}

function _createFakeAsyncDb(dir: string) {
  return {
    registerFileHandle: async (name: string, blob: Blob) => {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      writeFileSync(path.join(dir, name), bytes);
    },
    registerFileText: async (name: string, text: string) => {
      writeFileSync(path.join(dir, name), text, "utf8");
    },
    dropFile: async (name: string) => {
      rmSync(path.join(dir, name), { force: true });
    },
  };
}

function _createNodeOperations(
  options: Readonly<{
    connection: DuckDBConnection;
    dir: string;
    runRawQuery: NodeDuckDbHarness["runRawQuery"];
    dropTableViewAndFile: NodeDuckDbHarness["dropTableViewAndFile"];
  }>,
): DuckDbClientOperations {
  const fakeDb = _createFakeAsyncDb(options.dir);
  const fakeConn = {
    query: async (sql: string) => {
      await options.connection.run(sql);
    },
  };
  return createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => {
      return fakeConn;
    },
    closeConnection: async () => {},
    dropTableViewAndFile: options.dropTableViewAndFile,
    getDb: async () => {
      return fakeDb;
    },
    logger: createPartialDoubleForTest<ILogger>({
      log: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    }),
    runRawQuery: options.runRawQuery,
  });
}

async function _writeParquetBlob(
  options: Readonly<{
    connection: DuckDBConnection;
    dir: string;
    fileName: string;
    sql: string;
  }>,
): Promise<Blob> {
  const targetPath = path.join(options.dir, options.fileName);
  await options.connection.run(
    `COPY (${options.sql}) TO ${quoteSqlLiteral(targetPath)} (FORMAT PARQUET)`,
  );
  const bytes = readFileSync(targetPath);
  rmSync(targetPath, { force: true });
  return new Blob([bytes], { type: MIMEType.APPLICATION_PARQUET });
}

async function _withTempParquetPath<Result>(
  options: Readonly<{
    blob: Blob;
    dir: string;
    fileName: string;
    run: (filePath: string) => Promise<Result>;
  }>,
): Promise<Result> {
  const filePath = path.join(options.dir, options.fileName);
  writeFileSync(filePath, new Uint8Array(await options.blob.arrayBuffer()));
  try {
    return await options.run(filePath);
  } finally {
    rmSync(filePath, { force: true });
  }
}

type InspectorContext = Readonly<{
  connection: DuckDBConnection;
  dir: string;
  nextTempFile: (prefix: string) => string;
}>;

async function _describeParquetBlob(
  options: InspectorContext & Readonly<{ blob: Blob }>,
): Promise<string[]> {
  return await _withTempParquetPath({
    blob: options.blob,
    dir: options.dir,
    fileName: options.nextTempFile("describe"),
    run: async (filePath) => {
      const quoted = quoteSqlLiteral(filePath);
      const rows = await _readDuckDbRows({
        connection: options.connection,
        sql: `DESCRIBE SELECT * FROM read_parquet(${quoted})`,
      });
      return rows.map((row) => {
        return String(row.column_name);
      });
    },
  });
}

async function _countParquetBlobRows(
  options: InspectorContext & Readonly<{ blob: Blob }>,
): Promise<number> {
  return await _withTempParquetPath({
    blob: options.blob,
    dir: options.dir,
    fileName: options.nextTempFile("count"),
    run: async (filePath) => {
      const quoted = quoteSqlLiteral(filePath);
      const rows = await _readDuckDbRows({
        connection: options.connection,
        sql: `SELECT count(*)::INTEGER AS total FROM read_parquet(${quoted})`,
      });
      return Number(rows[0]?.total ?? 0);
    },
  });
}

async function _projectParquetBlob(
  options: InspectorContext &
    Readonly<{ columns: readonly string[]; parquetBlob: Blob }>,
): Promise<Blob> {
  return await _withTempParquetPath({
    blob: options.parquetBlob,
    dir: options.dir,
    fileName: options.nextTempFile("proj_in"),
    run: async (inPath) => {
      const cols = options.columns.map(quoteSqlIdentifier).join(", ");
      const quoted = quoteSqlLiteral(inPath);
      return await _writeParquetBlob({
        connection: options.connection,
        dir: options.dir,
        fileName: options.nextTempFile("proj_out"),
        sql: `SELECT ${cols} FROM read_parquet(${quoted})`,
      });
    },
  });
}

function _createParquetInspectors(context: InspectorContext) {
  return {
    writeParquetBlobFromSql: (sql: string) => {
      return _writeParquetBlob({
        connection: context.connection,
        dir: context.dir,
        fileName: context.nextTempFile("fixture"),
        sql,
      });
    },
    describeParquetBlob: (blob: Blob) => {
      return _describeParquetBlob({ ...context, blob });
    },
    countParquetBlobRows: (blob: Blob) => {
      return _countParquetBlobRows({ ...context, blob });
    },
    projectParquetBlob: (
      params: Readonly<{ columns: readonly string[]; parquetBlob: Blob }>,
    ) => {
      return _projectParquetBlob({ ...context, ...params });
    },
  };
}

async function _hasNodeRelation(
  options: Readonly<{
    connection: DuckDBConnection;
    tableType: "BASE TABLE" | "VIEW";
    name: string;
  }>,
): Promise<boolean> {
  const names = await _listRelations({
    connection: options.connection,
    tableType: options.tableType,
  });
  return names.includes(options.name);
}

function _createDropTableAdapter(
  options: Readonly<{
    connection: DuckDBConnection;
    getOperations: () => DuckDbClientOperations;
  }>,
): NodeDuckDbHarness["dropTableViewAndFile"] {
  const { connection, getOperations } = options;
  return async (dropOptions) => {
    await dropDuckDbTableViewAndFile({
      client: getOperations(),
      datasetDuckDbLease: dropOptions.datasetDuckDbLease!,
      hasTable: (name) => {
        return _hasNodeRelation({ connection, tableType: "BASE TABLE", name });
      },
      hasView: (name) => {
        return _hasNodeRelation({ connection, tableType: "VIEW", name });
      },
      preserveLocationLookupForReload:
        dropOptions[PRESERVE_LOCATION_LOOKUP_FOR_RELOAD] === true,
      tableOrViewName: dropOptions.tableOrViewName,
    });
  };
}

function _createTableAdapters(
  options: Readonly<{
    connection: DuckDBConnection;
    dir: string;
    runRawQuery: NodeDuckDbHarness["runRawQuery"];
  }>,
) {
  const { connection, dir, runRawQuery } = options;
  const operationsRef: { current?: DuckDbClientOperations } = {};
  const dropTableViewAndFile = _createDropTableAdapter({
    connection,
    getOperations: () => {
      return operationsRef.current!;
    },
  });
  operationsRef.current = _createNodeOperations({
    connection,
    dir,
    runRawQuery,
    dropTableViewAndFile,
  });
  return {
    dropTableViewAndFile,
    getTableOrViewNames: async () => {
      const [tables, views] = await Promise.all([
        _listRelations({ connection, tableType: "BASE TABLE" }),
        _listRelations({ connection, tableType: "VIEW" }),
      ]);
      return [...tables, ...views];
    },
    loadParquet: (loadOptions: Readonly<DuckDbLoadParquetOptions>) => {
      return loadParquetIntoDuckDb({
        ...loadOptions,
        client: operationsRef.current!,
        datasetDuckDbLease: loadOptions.datasetDuckDbLease!,
      });
    },
  };
}

/**
 * Creates a Node DuckDB harness backed by `connection` and a dedicated temp
 * directory configured via DuckDB's `file_search_path`.
 */
export async function createNodeDuckDbHarness(
  connection: DuckDBConnection,
): Promise<NodeDuckDbHarness> {
  const dir = mkdtempSync(path.join(tmpdir(), "ava-location-refresh-"));
  await connection.run(`SET file_search_path = ${quoteSqlLiteral(dir)}`);
  // DuckDB caches file bytes by name. The browser engine gives every registered
  // file the same date, so it cannot tell that a file was replaced. Without
  // this setting the Node engine would notice, and hide reads of old bytes.
  await connection.run("SET validate_external_file_cache = 'NO_VALIDATION'");
  let tempCounter = 0;
  const nextTempFile = (prefix: string) => {
    tempCounter += 1;
    return `${prefix}_${tempCounter}.parquet`;
  };
  const runRawQuery: NodeDuckDbHarness["runRawQuery"] = async (
    queryString,
    options = {},
  ) => {
    const sql = getQueryStringFromParams({
      queryString,
      params: options.params ?? {},
    });
    if (options.returnType === "parquet") {
      return await _writeParquetBlob({
        connection,
        dir,
        fileName: nextTempFile("export"),
        sql,
      });
    }
    return { data: await _readDuckDbRows({ connection, sql }) };
  };
  return {
    connection,
    dir,
    readRows: (sql) => {
      return _readDuckDbRows({ connection, sql });
    },
    ..._createParquetInspectors({ connection, dir, nextTempFile }),
    ..._createTableAdapters({ connection, dir, runRawQuery }),
    runRawQuery,
    cleanup: () => {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
