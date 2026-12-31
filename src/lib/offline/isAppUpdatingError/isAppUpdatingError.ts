import { isAppUpdateWaitEnabled } from "@/lib/offline/isAppUpdateWaitEnabled/isAppUpdateWaitEnabled";
import type { Database } from "$/types/database.types";

/** The table this version of the app cannot work without. */
export const MAIN_TABLE_NAME =
  "dashboards" satisfies keyof Database["public"]["Tables"];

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
  try {
    if (typeof error !== "object" || error === null) {
      return false;
    }
    if (!("code" in error) || !("message" in error)) {
      return false;
    }
    return (
      ((error.code === "PGRST205" &&
        error.message ===
          `Could not find the table 'public.${MAIN_TABLE_NAME}' in the schema cache`) ||
        (error.code === "42P01" &&
          error.message ===
            `relation "public.${MAIN_TABLE_NAME}" does not exist`)) &&
      isAppUpdateWaitEnabled()
    );
  } catch {
    return false;
  }
}
