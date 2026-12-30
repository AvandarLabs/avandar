/**
 * Pins that column projection is a bare SELECT: same rows, same order, no
 * DISTINCT.
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { projectParquetBlob } from "@/clients/DuckDbClient/projectParquetBlob/projectParquetBlob";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";

vi.mock("@/clients/DuckDbClient/duckDbFileRegistry", () => {
  return {
    registerParquetFile: async ({
      db,
      tableName,
      blob,
    }: {
      db: { registerFileHandle: (name: string, blob: Blob) => Promise<void> };
      tableName: string;
      blob: Blob;
    }) => {
      return db.registerFileHandle(tableName, blob);
    },
  };
});
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";

describe("projectParquetBlob row-order contract", () => {
  it("keeps row count and order when projecting two of three columns", async () => {
    await withDuckDb(async (connection) => {
      await connection.run(
        "CREATE TABLE src AS SELECT * FROM (VALUES (1, 'x', 'a'), (1, 'x', 'b'), (2, 'y', 'c')) t(id, label, extra)",
      );
      await connection.run(
        "CREATE TABLE projected AS SELECT id, label FROM src",
      );
      const source = await connection.runAndReadAll(
        "SELECT id, label FROM src",
      );
      const projected = await connection.runAndReadAll(
        "SELECT * FROM projected",
      );
      expect(projected.getRowObjects()).toEqual(source.getRowObjects());
      expect(projected.getRowObjects()).toHaveLength(3);
      expect(Object.keys(projected.getRowObjects()[0] ?? {}).sort()).toEqual([
        "id",
        "label",
      ]);
    });
  });
});

function _createProjectionTestClient({
  connection,
  dir,
}: Readonly<{
  connection: Parameters<Parameters<typeof withDuckDb>[0]>[0];
  dir: string;
}>): DuckDbClientOperations {
  const db = {
    registerFileHandle: async (name: string, blob: Blob) => {
      await writeFile(join(dir, name), Buffer.from(await blob.arrayBuffer()));
    },
    dropFile: async (name: string) => {
      await rm(join(dir, name));
    },
  };
  return createPartialDoubleForTest<DuckDbClientOperations>({
    getDb: async () => {
      return db;
    },
    runRawQuery: async (
      sql: string,
      options: { params?: { fileName?: string }; returnType?: string },
    ) => {
      const path = join(dir, String(options.params?.fileName));
      const query = sql.replace("$fileName$", path);
      if (options.returnType === "parquet") {
        const output = join(dir, "output.parquet");
        await connection.run(`COPY (${query}) TO '${output}' (FORMAT PARQUET)`);
        return new Blob([await readFile(output)]);
      }
      const rows = await connection.runAndReadAll(query);
      return { data: rows.getRowObjects() };
    },
  });
}

describe("projectParquetBlob identifier matching", () => {
  it.each([
    '1 AS "État", 2 AS "état", 3 AS "spare"',
    '2 AS "état", 1 AS "État", 3 AS "spare"',
  ])("projects distinct identifiers from %s", async (selectList) => {
    const dir = await mkdtemp(join(tmpdir(), "projection-"));
    try {
      await withDuckDb(async (connection) => {
        const sourcePath = join(dir, "source.parquet");
        await connection.run(
          `COPY (SELECT ${selectList}, 4 AS "county") TO '${sourcePath}' (FORMAT PARQUET)`,
        );
        const client = _createProjectionTestClient({ connection, dir });
        const source = new Blob([await readFile(sourcePath)]);
        const lease = createPartialDoubleForTest<DatasetDuckDbLease>({
          datasetIds: new Set<string>(),
        });
        let projectionIndex = 0;
        async function project(columns: string[]): Promise<string> {
          const blob = await projectParquetBlob({
            client,
            columns,
            datasetDuckDbLease: lease,
            parquetBlob: source,
          });
          const path = join(dir, `slice-${projectionIndex++}.parquet`);
          await writeFile(path, Buffer.from(await blob.arrayBuffer()));
          return path;
        }
        const cold = await project(["État"]);
        await project(["état"]);
        const growth = await project(["État", "état"]);
        const ascii = await project(["County"]);
        for (const [path, column, value] of [
          [cold, "État", 1],
          [growth, "État", 1],
          [growth, "état", 2],
          [ascii, "county", 4],
        ] as const) {
          const rows = await connection.runAndReadAll(
            `SELECT _ava_slice."${column}" FROM (SELECT * FROM read_parquet('${path}')) AS _ava_slice`,
          );
          expect(rows.getRowObjects()).toEqual([{ [column]: value }]);
        }
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
