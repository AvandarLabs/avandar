import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  EXCLUDED_TABLES,
  SYNCABLE_TABLES,
} from "../../sync/syncable-tables";
import { makeBaselineSql } from "./makeBaselineSql/makeBaselineSql";

const _SCHEMAS_DIRECTORY = fileURLToPath(
  new URL("../../../../supabase/schemas", import.meta.url),
);

/** Where the committed SQLite baseline lives. */
export const BASELINE_PATH = fileURLToPath(
  new URL(
    "../../migrations/00000000000000_baseline.gen.sql",
    import.meta.url,
  ),
);

/**
 * Builds the SQLite baseline from the repository's schema files and table
 * manifest. The gen script writes the result and the check script compares it
 * with the committed file.
 */
export function makeBaselineFromSchemas(): string {
  const schemaFiles = readdirSync(_SCHEMAS_DIRECTORY)
    .filter((name) => {
      return name.endsWith(".sql");
    })
    .sort()
    .map((name) => {
      return readFileSync(join(_SCHEMAS_DIRECTORY, name), "utf8");
    });
  return makeBaselineSql({
    schemaFiles,
    syncableTables: SYNCABLE_TABLES,
    excludedTables: EXCLUDED_TABLES,
  });
}
