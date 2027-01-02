import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";

vi.mock("@/clients/DuckDbClient/duckDbFileRegistry", () => {
  return { registerParquetFile: vi.fn(async () => {}) };
});

/** Names a concept spine with no public relation. */
export const SPINE_TABLE_NAME =
  "concept_d6dddc05-d87a-4ee5-9395-ea3ff9ad1227__individuals";

/** Creates a DuckDB test client and captures its statements. */
export function createFakeClient(fileColumnName = "SES"): {
  client: DuckDbClientOperations;
  runRawQuery: ReturnType<typeof vi.fn>;
  statements: string[];
} {
  const statements: string[] = [];
  const runRawQuery = vi.fn(async (queryString: string) => {
    statements.push(queryString);
    if (queryString.startsWith("SELECT DISTINCT kept_value")) {
      return { data: [{ kept_value: "7" }] };
    }
    if (queryString.startsWith("DESCRIBE SELECT * FROM read_parquet")) {
      return {
        data: [{ column_name: fileColumnName, column_type: "VARCHAR" }],
      };
    }
    return {
      data: queryString.startsWith("DESCRIBE")
        ? [{ column_name: "external_id", column_type: "VARCHAR" }]
        : [{ count: 3n }],
    };
  });
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: vi.fn(async () => {
      return {
        query: vi.fn(async (sql: string) => {
          statements.push(sql);
        }),
      };
    }),
    closeConnection: vi.fn(async () => {}),
    dropTableViewAndFile: vi.fn(async () => {}),
    getDb: vi.fn(async () => {
      return {};
    }),
    runRawQuery,
  });
  return { client, runRawQuery, statements };
}
