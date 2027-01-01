import { useQuery } from "@avandar/query-hooks";
import { makeMap, prop, where } from "@avandar/utils";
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
import { getDataPageRowOfflineStatus } from "../getDataPageRowOfflineStatus/getDataPageRowOfflineStatus";
import { makeDataPageRows } from "../makeDataPageRows/makeDataPageRows";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";

function useCachedDrafts({
  dataPages,
  workspaceId,
  userId,
}: Readonly<{
  dataPages: readonly DataPage.T[];
  workspaceId: DataPage.T["workspaceId"];
  userId: User.Id | undefined;
}>):
  | Awaited<ReturnType<typeof DataPageDraftClient.getLocalDrafts>>
  | undefined {
  const queryClient = useQueryClient();
  const queryKey = LocalDraftCache.queryKey({ workspaceId, accountId: userId });
  const [cachedDrafts, , { isError, isStale }] = useQuery({
    queryKey,
    queryFn: DataPageDraftClient.getLocalDrafts,
    enabled: userId !== undefined,
    networkMode: "always",
    // Rescan on mount and focus. Only invalidation makes prior evidence stale.
    staleTime: Infinity,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    meta: { persist: false },
  });
  const rescanLocalDrafts = useEffectEvent(
    ({ accountId, dataPageId }: { accountId: string; dataPageId: string }) => {
      if (
        accountId === userId &&
        dataPages.some((page) => {
          return page.id === dataPageId;
        })
      ) {
        LocalDraftCache.invalidate({ queryClient, queryKey });
      }
    },
  );
  useEffect(
    function watchLocalDraftCache() {
      return userId === undefined
        ? undefined
        : LocalDraftCache.observe(rescanLocalDrafts);
    },
    [userId],
  );
  return !isError && !isStale ? cachedDrafts : undefined;
}

function useWorkspaceSources({
  workspaceId,
  userId,
}: Readonly<{
  workspaceId: DataPage.T["workspaceId"];
  userId: User.Id | undefined;
}>) {
  const [datasets = []] = DatasetClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  const [localDatasets = []] = LocalDatasetClient.useGetAll({
    where: {
      userId: { eq: userId as User.Id },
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
  const [maps = []] = AvaMapClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  return { datasets, localDatasets, maps };
}

/**
 * Joins readable drafts and local content for a workspace list, for example
 * when the page table displays offline status.
 */
export function useDataPageRows({
  dataPages,
  workspaceId,
}: Readonly<{
  dataPages: DataPage.T[];
  workspaceId: DataPage.T["workspaceId"];
}>): {
  rows: DataPageRow[];
  getOfflineStatus: (row: DataPageRow) => "none" | "partial" | "full";
} {
  const user = useCurrentUser();
  const userId = user?.id;
  const { data, error } = useDataPageDraftSummaries({ workspaceId });
  const drafts = error ? [] : (data ?? []);
  const localDrafts = useCachedDrafts({ dataPages, workspaceId, userId });
  const { datasets, localDatasets, maps } = useWorkspaceSources({
    workspaceId,
    userId,
  });
  const rows = makeDataPageRows({ dataPages, drafts, currentUserId: user?.id });
  const draftIds = new Set(drafts.map(prop("dataPageId")));
  const workspaceDatasetIds = datasets.map(prop("id"));
  const localDatasetIds = new Set(localDatasets.map(prop("datasetId")));
  const datasetIdsByMap = makeMap(maps, {
    key: "id",
    valueFn: ({ config }) => {
      return getDatasetIdsFromMapConfig(config);
    },
  });
  return {
    rows,
    getOfflineStatus: (row) => {
      return getDataPageRowOfflineStatus({
        dataPage: row.dataPage,
        hasDraft: draftIds.has(row.dataPage.id),
        localDraft: localDrafts?.get(row.dataPage.id),
        workspaceDatasetIds,
        localDatasetIds,
        datasetIdsByMap,
      });
    },
  };
}
