import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SYNCABLE_TABLES } from "../../sync/syncable-tables";
import { makeBaselineSql } from "./makeBaselineSql/makeBaselineSql";
import { readSchemaFacts } from "./readSchemaFacts/readSchemaFacts";

const _SCHEMAS_DIRECTORY = fileURLToPath(
  new URL("../../../../supabase/schemas", import.meta.url),
);

/** Where the committed SQLite baseline lives. */
export const BASELINE_PATH = fileURLToPath(
  new URL("../../migrations/00000000000000_baseline.gen.sql", import.meta.url),
);

function _readSchemas(): string[] {
  return readdirSync(_SCHEMAS_DIRECTORY)
    .filter((name) => {
      return name.endsWith(".sql");
    })
    .sort()
    .map((name) => {
      return readFileSync(join(_SCHEMAS_DIRECTORY, name), "utf8");
    });
}

/**
 * Returns the frozen legacy SQLite baseline SQL for generation, drift
 * checks, and fresh-load tests.
 */
export function makeBaselineFromSchemas(
  schemaFiles: readonly string[] = _readSchemas(),
): string {
  return makeBaselineSql({
    schemaFiles,
    syncableTables: SYNCABLE_TABLES,
    excludedTables: readSchemaFacts(schemaFiles)
      .tables.map(({ name }) => {
        return name;
      })
      .filter((name) => {
        return !(SYNCABLE_TABLES as readonly string[]).includes(name);
      }),
  });
}
