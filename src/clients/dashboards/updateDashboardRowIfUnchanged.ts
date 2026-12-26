import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

type OptimisticDashboard = Pick<
  Dashboard.T,
  | "id"
  | "snapshotRevision"
  | "snapshotTransitionKind"
  | "snapshotTransitionRevision"
  | "updatedAt"
>;

/**
 * Updates a dashboard row, but only while its `updatedAt` and its three
 * `snapshot*` columns still hold the values the caller read.
 *
 * Returns the updated row, or `undefined` when another writer changed one of
 * those columns first. An `undefined` therefore means "your copy is stale",
 * not "no such dashboard".
 */
export async function updateDashboardRowIfUnchanged(
  options: Readonly<{
    dbClient: AvaSupabaseDBClient;
    dashboard: OptimisticDashboard;
    dbUpdate: Dashboard.T<"DBUpdate">;
  }>,
): Promise<Dashboard.T<"DBRead"> | undefined> {
  const { dashboard, dbClient, dbUpdate } = options;
  let updateQuery = dbClient
    .from("dashboards")
    .update(dbUpdate)
    .eq("id", dashboard.id)
    .eq("updated_at", dashboard.updatedAt);

  updateQuery =
    dashboard.snapshotRevision === undefined
      ? updateQuery.is("snapshot_revision", null)
      : updateQuery.eq("snapshot_revision", dashboard.snapshotRevision);

  updateQuery =
    dashboard.snapshotTransitionKind === undefined
      ? updateQuery.is("snapshot_transition_kind", null)
      : updateQuery.eq(
          "snapshot_transition_kind",
          dashboard.snapshotTransitionKind,
        );

  updateQuery =
    dashboard.snapshotTransitionRevision === undefined
      ? updateQuery.is("snapshot_transition_revision", null)
      : updateQuery.eq(
          "snapshot_transition_revision",
          dashboard.snapshotTransitionRevision,
        );
  try {
    const { data } = await updateQuery.select("*").throwOnError();
    return data.at(0);
  } catch (error) {
    AppUpdateWait.reportError(error);
    throw error;
  }
}
