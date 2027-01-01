import { useQuery } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { useDataPageDraftSummaries } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { LocalDraftCache } from "@/clients/dataPages/drafts/LocalDraftCache";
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
  const queryClient = useQueryClient();
  const userId = user?.id;
  const queryKey = LocalDraftCache.queryKey(workspaceId, userId);
  const { data, error } = useDataPageDraftSummaries({ workspaceId });
  const drafts = error ? [] : (data ?? []);
  const [cachedDrafts, , { isError, isFetching }] = useQuery({
    queryKey,
    queryFn: DataPageDraftClient.getLocalDrafts,
    enabled: userId !== undefined,
    networkMode: "always",
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    meta: { persist: false },
  });
  const localDrafts = isError || isFetching ? undefined : cachedDrafts;
  const rescanLocalDrafts = useEffectEvent(
    ({ accountId, dataPageId }: { accountId: string; dataPageId: string }) => {
      if (
        accountId === userId &&
        dataPages.some((page) => page.id === dataPageId)
      ) {
        LocalDraftCache.invalidate(queryClient, queryKey);
      }
    },
  );
  useEffect(function watchLocalDraftCache() {
    if (userId === undefined) {
      return undefined;
    }
    return LocalDraftCache.observe(rescanLocalDrafts);
  }, [userId]);
  const [datasets = []] = DatasetClient.useGetAll(where("workspace_id", "eq", workspaceId));
  const [localDatasets = []] = LocalDatasetClient.useGetAll({
    where: {
      userId: { eq: user?.id as User.Id },
      workspaceId: { eq: workspaceId },
    },
    // Import writes to Dexie directly. A workspace's pre-import query
    // result may still be fresh when the person enters the page list.
    useQueryOptions: {
      enabled: userId !== undefined,
      networkMode: "always",
      refetchOnMount: "always",
      refetchOnWindowFocus: "always",
    },
  });
  const [maps = []] = AvaMapClient.useGetAll(where("workspace_id", "eq", workspaceId));
  const rows = makeDataPageRows({ dataPages, drafts, currentUserId: user?.id });
  const draftIds = new Set(drafts.map((draft) => draft.dataPageId));
  const datasetIdsByMap = new Map(maps.map((map) => [map.id, getDatasetIdsFromMapConfig(map.config)]));
  return { rows, getOfflineStatus: (row) => getDataPageRowOfflineStatus({ dataPage: row.dataPage, hasDraft: draftIds.has(row.dataPage.id), localDraft: localDrafts?.get(row.dataPage.id), workspaceDatasetIds: datasets.map((dataset) => dataset.id), localDatasetIds: new Set(localDatasets.map((dataset) => dataset.datasetId)), datasetIdsByMap }) };
}
