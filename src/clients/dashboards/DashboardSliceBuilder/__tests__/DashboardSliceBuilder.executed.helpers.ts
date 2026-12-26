/** DuckDB runner helpers for DashboardSliceBuilder executed tests. */
import { createRequire } from "node:module";
import {
  createDuckDB,
  NODE_RUNTIME,
  VoidLogger,
} from "@duckdb/duckdb-wasm/blocking";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { DuckDBBindings } from "@duckdb/duckdb-wasm/blocking";

/** Builds slice SQL for a single `value` column with one row filter. */
export function buildSingleValueSliceSql({
  baseSelectExpr,
  rowFilter,
}: Readonly<{
  baseSelectExpr: string;
  rowFilter: PublishSliceConfig.RowFilter;
}>): string {
  return DashboardSliceBuilder.buildSliceSql({
    baseSelectExpr,
    plan: { columns: ["value"], rowFilters: [rowFilter] },
  });
}

/** Result rows returned by a slice SQL execution helper. */
export type SqlRows = { columns: string[]; rows: string[][] };

/** Executes SQL on native DuckDB in UTC timezone. */
export async function runNativeSliceSql(sql: string): Promise<SqlRows> {
  return withDuckDb(async (connection) => {
    await connection.run("SET TimeZone = 'UTC'");
    const result = await connection.runAndReadAll(sql);
    return {
      columns: result.columnNames(),
      rows: result.getRows().map((row) => {
        return row.map(String);
      }),
    };
  });
}

/** Instantiates a blocking DuckDB-Wasm instance for application SQL tests. */
export async function createApplicationDuckDb(): Promise<DuckDBBindings> {
  const require = createRequire(import.meta.url);
  const appDb = await createDuckDB(
    {
      mvp: {
        mainModule: require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm"),
        mainWorker: require.resolve(
          "@duckdb/duckdb-wasm/dist/duckdb-node-mvp.worker.cjs",
        ),
      },
      eh: {
        mainModule: require.resolve("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm"),
        mainWorker: require.resolve(
          "@duckdb/duckdb-wasm/dist/duckdb-node-eh.worker.cjs",
        ),
      },
    },
    new VoidLogger(),
    NODE_RUNTIME,
  );
  await appDb.instantiate(() => {});
  return appDb;
}

/** Executes SQL against an initialized application DuckDB-Wasm instance. */
export function runApplicationSliceSql({
  appDb,
  sql,
}: Readonly<{
  appDb: DuckDBBindings | undefined;
  sql: string;
}>): SqlRows {
  if (appDb === undefined) {
    throw new Error("The application database must be initialized.");
  }
  const connection = appDb.connect();
  try {
    connection.query("SET TimeZone = 'UTC'");
    const result = connection.query(sql);
    return {
      columns: result.schema.fields.map(({ name }) => {
        return name;
      }),
      rows: result.toArray().map((row) => {
        return Object.values(row.toJSON()).map(String);
      }),
    };
  } finally {
    connection.close();
  }
}
