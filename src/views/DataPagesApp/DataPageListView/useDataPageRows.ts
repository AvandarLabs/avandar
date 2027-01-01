import { where } from "@avandar/utils";
import { useQuery } from "@tanstack/react-query";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { useDataPageDraftSummaries } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { getDatasetIdsFromMapConfig } from "@/clients/maps/getDatasetIdsFromMapConfig/getDatasetIdsFromMapConfig";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { getDataPageRowOfflineStatus } from "./getDataPageRowOfflineStatus";
import { makeDataPageRows } from "./makeDataPageRows/makeDataPageRows";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageRow } from "./makeDataPageRows/makeDataPageRows";

/** Joins readable drafts and locally available content to the workspace list. */
export function useDataPageRows(dataPages: DataPage.T[], workspaceId: DataPage.T["workspaceId"]): { rows: DataPageRow[]; getOfflineStatus: (row: DataPageRow) => "none" | "partial" | "full" } {
  const user = useCurrentUser();
  const { data, error } = useDataPageDraftSummaries({ workspaceId });
  const drafts = error ? [] : (data ?? []);
  const { data: localDrafts } = useQuery({ queryKey: ["local-drafts", workspaceId, user?.id], queryFn: DataPageDraftClient.getLocalDrafts, enabled: user !== undefined, networkMode: "always", meta: { persist: false } });
  const [datasets = []] = DatasetClient.useGetAll(where("workspace_id", "eq", workspaceId));
  const [localDatasets = []] = LocalDatasetClient.useGetAll({ where: { userId: { eq: user?.id as User.Id }, workspaceId: { eq: workspaceId } }, useQueryOptions: { enabled: !!user } });
  const [maps = []] = AvaMapClient.useGetAll(where("workspace_id", "eq", workspaceId));
  const rows = makeDataPageRows({ dataPages, drafts, currentUserId: user?.id });
  const draftIds = new Set(drafts.map((draft) => draft.dataPageId));
  const datasetIdsByMap = new Map(maps.map((map) => [map.id, getDatasetIdsFromMapConfig(map.config)]));
  return { rows, getOfflineStatus: (row) => getDataPageRowOfflineStatus({ dataPage: row.dataPage, hasDraft: draftIds.has(row.dataPage.id), localDraft: localDrafts?.get(row.dataPage.id), workspaceDatasetIds: datasets.map((dataset) => dataset.id), localDatasetIds: new Set(localDatasets.map((dataset) => dataset.datasetId)), datasetIdsByMap }) };
}
