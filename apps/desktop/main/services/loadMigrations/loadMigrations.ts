import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * A migration step identified by its filename, which orders the step and
 * acts as its key in the migration history.
 */
export type Migration = Readonly<{
  name: string;
  sql: string;
}>;

/**
 * Suffix the migration generator stamps onto every emitted file. Picked
 * up via this constant rather than a hard-coded literal so the runner
 * stays in step with `apps/desktop/scripts/gen-sqlite-migrations/`.
 */
const MIGRATION_FILE_SUFFIX = ".gen.sql";

/**
 * Loads every `.gen.sql` migration file out of `dir`, sorted by filename.
 *
 * The lexical sort matches the timestamp prefix the generator stamps on
 * each filename (e.g. `20250706214712_init_db.gen.sql`), which is the
 * same ordering the bookkeeping table in {@link runMigrations} expects.
 * Subdirectories and any file that does not end in `.gen.sql` are
 * ignored: README files and editor backups must not be applied.
 *
 * @param dir - Absolute path to a directory of generated migrations.
 * @returns The migration list, ready to pass to `runMigrations`.
 */
export function loadMigrationsFromDir(dir: string): readonly Migration[] {
  const entries = readdirSync(dir);
  const files = entries
    .filter((name) => {
      if (!name.endsWith(MIGRATION_FILE_SUFFIX)) {
        return false;
      }
      const stats = statSync(join(dir, name));
      return stats.isFile();
    })
    .sort();

  const migrations = files.map((name) => {
    return {
      name,
      sql: readFileSync(join(dir, name), "utf8"),
    };
  });
  const baseline = migrations.find(({ name }) => {
    return name === "00000000000000_baseline.gen.sql";
  });
  const index =
    /\bcreate index idx_crosswalks__datasets__layout_id_dataset_id on crosswalks__datasets\s*\(layout_id,\s*dataset_id\);/i;
  if (!baseline || !index.test(baseline.sql)) {
    return migrations;
  }
  // A fresh baseline already contains this exact transition. Keep all other
  // statements and migration failures intact, including the old-baseline path.
  return migrations.map((migration) => {
    return migration.name ===
      "20261221232650_crosswalk_layout_visibility.gen.sql"
      ? {
          ...migration,
          sql: migration.sql.replace(index, (statement) => {
            return statement.replace(
              /create index/i,
              "CREATE INDEX IF NOT EXISTS",
            );
          }),
        }
      : migration;
  });
}
