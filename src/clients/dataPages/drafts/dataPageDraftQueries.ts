import { useQuery } from "@avandar/query-hooks";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { DataPageDraftClient } from "./DataPageDraftClient/DataPageDraftClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageDraftSummary } from "./DataPageDraftClient/DataPageDraftClient";
import type { UseQueryResult } from "@tanstack/react-query";

/** Stable draft keys used by editor saves and workspace lists. */
export const dataPageDraftKeys = {
  /** The stored document and revision of one page. */
  draft: (
    dataPageId: DataPage.Id,
  ): readonly ["data-page-drafts", "draft", DataPage.Id] => {
    return ["data-page-drafts", "draft", dataPageId] as const;
  },
  /** The editable draft titles and dates in one workspace. */
  summaries: (
    workspaceId: Workspace.Id,
  ): readonly ["data-page-drafts", "summaries", Workspace.Id] => {
    return ["data-page-drafts", "summaries", workspaceId] as const;
  },
};

/** Gives a workspace list its editable draft titles and save dates. */
export function useDataPageDraftSummaries(
  options: Readonly<{ workspaceId: Workspace.Id }>,
): UseQueryResult<DataPageDraftSummary[]> {
  const { workspaceId } = options;
  const user = useCurrentUser();
  const [, , result] = useQuery({
    queryKey: [...dataPageDraftKeys.summaries(workspaceId), user?.id],
    queryFn: () => {
      return DataPageDraftClient.getDraftSummaries({ workspaceId });
    },
    enabled: user !== undefined,
    staleTime: 0,
    refetchOnMount: "always",
    // The service worker owns the durable copy and its account isolation.
    meta: { persist: false },
  });
  return result;
}
