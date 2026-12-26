import { isDesktop } from "$/platform/isDesktop";
import type { Database } from "$/types/database.types";

/** The table this version of the app cannot work without. */
export const MAIN_TABLE_NAME =
  "dashboards" satisfies keyof Database["public"]["Tables"];

/**
 * How the API reports a table that does not exist: `PGRST205` once it has
 * reloaded its list of tables, and Postgres's own `42P01` just before that.
 */
const MISSING_TABLE_ERROR_CODES: readonly unknown[] = ["PGRST205", "42P01"];

/**
 * Only the message names the table that is missing. The API's hint may name
 * the main table as a suggestion when another table is missing, so the hint is
 * never read. The trailing `\b` keeps `<table>__something` from matching.
 */
const MAIN_TABLE_PATTERN = new RegExp(`\\bpublic\\.${MAIN_TABLE_NAME}\\b`);

/**
 * Whether an error means that the database has moved on to a newer version of
 * the app than the one running in this tab. Network failures, server errors,
 * refused access and other missing tables are not that, and return `false`.
 *
 * Always `false` in the desktop app: it ships with its own copy of the app, so
 * reloading cannot bring it a newer version. Also `false` on a development
 * server, where a missing table means that the local database is behind.
 *
 * @param error - The caught error, of unknown shape.
 * @returns `true` if the app should wait for the update to finish.
 */
export function isAppUpdatingError(error: unknown): boolean {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    !("message" in error)
  ) {
    return false;
  }
  return (
    MISSING_TABLE_ERROR_CODES.includes(error.code) &&
    MAIN_TABLE_PATTERN.test(String(error.message)) &&
    !isDesktop() &&
    !import.meta.env.DEV
  );
}
