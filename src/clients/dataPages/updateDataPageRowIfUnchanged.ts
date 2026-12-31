import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

type OptimisticDataPage = Pick<
  DataPage.T,
  | "id"
  | "snapshotRevision"
  | "snapshotTransitionKind"
  | "snapshotTransitionRevision"
  | "updatedAt"
>;

/**
 * Updates a data page row, but only while its `updatedAt` and its three
 * `snapshot*` columns still hold the values the caller read.
 *
 * Returns the updated row, or `undefined` when another writer changed one of
 * those columns first. An `undefined` therefore means "your copy is stale",
 * not "no such data page".
 */
export async function updateDataPageRowIfUnchanged(
  options: Readonly<{
    dbClient: AvaSupabaseDBClient;
    dataPage: OptimisticDataPage;
    dbUpdate: DataPage.T<"DBUpdate">;
  }>,
): Promise<DataPage.T<"DBRead"> | undefined> {
  const { dataPage, dbClient, dbUpdate } = options;
  let updateQuery = dbClient
    .from("data_pages")
    .update(dbUpdate)
    .eq("id", dataPage.id)
    .eq("updated_at", dataPage.updatedAt);

  updateQuery =
    dataPage.snapshotRevision === undefined
      ? updateQuery.is("snapshot_revision", null)
      : updateQuery.eq("snapshot_revision", dataPage.snapshotRevision);

  updateQuery =
    dataPage.snapshotTransitionKind === undefined
      ? updateQuery.is("snapshot_transition_kind", null)
      : updateQuery.eq(
          "snapshot_transition_kind",
          dataPage.snapshotTransitionKind,
        );

  updateQuery =
    dataPage.snapshotTransitionRevision === undefined
      ? updateQuery.is("snapshot_transition_revision", null)
      : updateQuery.eq(
          "snapshot_transition_revision",
          dataPage.snapshotTransitionRevision,
        );
  try {
    const { data } = await updateQuery.select("*").throwOnError();
    return data.at(0);
  } catch (error) {
    AppUpdateWait.reportError(error);
    throw error;
  }
}
