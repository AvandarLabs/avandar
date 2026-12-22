import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { isDesktop } from "$/platform/isDesktop";
import { ipcSqliteTransport } from "$/RdbCrudClient/ipcSqliteTransport";
import { updateDashboardRowIfUnchanged } from "@/clients/dashboards/updateDashboardRowIfUnchanged";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

type DashboardSaveVersion = Pick<
  Dashboard.T,
  | "updatedAt"
  | "snapshotRevision"
  | "snapshotTransitionKind"
  | "snapshotTransitionRevision"
>;

/**
 * Saves an editor document only while its loaded row version still matches.
 * Uses the same backend as dashboard CRUD reads and returns no row on conflict.
 */
export async function saveDashboardIfUnchanged(
  options: Readonly<{
    dashboardId: Dashboard.Id;
    expectedVersion: DashboardSaveVersion;
    name: string;
    config: Dashboard.T["config"];
  }>,
): Promise<Dashboard.T | undefined> {
  const dbUpdate = DashboardParsers.fromModelUpdateToDBUpdate({
    name: options.name,
    config: options.config,
  });
  if (isDesktop()) {
    const version = options.expectedVersion;
    const { rows } = await ipcSqliteTransport.query({
      sql: `update "dashboards" set "name" = ?, "config" = ?, "updated_at" = ?
        where "id" = ? and "updated_at" = ?
        and "snapshot_revision" is ?
        and "snapshot_transition_kind" is ?
        and "snapshot_transition_revision" is ? returning *`,
      params: [
        dbUpdate.name,
        JSON.stringify(dbUpdate.config),
        new Date(Math.max(Date.now(), Date.parse(version.updatedAt) + 1)).toISOString(),
        options.dashboardId,
        version.updatedAt,
        version.snapshotRevision ?? null,
        version.snapshotTransitionKind ?? null,
        version.snapshotTransitionRevision ?? null,
      ],
    });
    const row = rows[0];
    return row
      ? DashboardParsers.fromDBReadToModelRead({
          ...row,
          config: typeof row.config === "string" ? JSON.parse(row.config) : row.config,
          is_public: Boolean(row.is_public),
          is_restricted: Boolean(row.is_restricted),
        } as Dashboard.T<"DBRead">)
      : undefined;
  }
  const row = await updateDashboardRowIfUnchanged({
    dbClient: AvaSupabase.db(),
    dashboard: { id: options.dashboardId, ...options.expectedVersion },
    dbUpdate,
  });
  return row ? DashboardParsers.fromDBReadToModelRead(row) : undefined;
}
