import { join } from "node:path";

/**
 * Picks the directory the SQLite migration runner reads from at startup.
 *
 * In development the source tree is the runtime: Bun executes
 * `main/index.ts` in place, so `<mainDir>/../migrations` is the
 * committed `apps/desktop/migrations/` folder. In production the
 * bundled Electrobun app copies that folder to
 * `<RESOURCES_FOLDER>/app/migrations/` (see `electrobun.config.ts`).
 *
 * An override (typically `process.env.AVA_MIGRATIONS_DIR`) wins in
 * both modes; used by end-to-end tests that point the desktop at a
 * fixture directory.
 *
 * Pure: performs no I/O and does not check that the chosen path exists.
 *
 * @returns Absolute path to the directory to feed `loadMigrationsFromDir`.
 */
export function resolveMigrationsDir(
  options: Readonly<{
    mode: "development" | "production";
    /** Absolute path to `apps/desktop/main/` at runtime. */
    mainDir: string;
    /** Electrobun's `PATHS.RESOURCES_FOLDER` in production. */
    resourcesFolder: string;
    /** Explicit override (e.g. `AVA_MIGRATIONS_DIR`). Empty string = unset. */
    override: string | undefined;
  }>,
): string {
  if (options.override !== undefined && options.override !== "") {
    return options.override;
  }
  if (options.mode === "development") {
    return join(options.mainDir, "..", "migrations");
  }
  return join(options.resourcesFolder, "app", "migrations");
}
