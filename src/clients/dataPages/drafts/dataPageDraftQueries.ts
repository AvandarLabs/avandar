import { useQuery } from "@avandar/query-hooks";
import { isDesktop } from "$/platform/isDesktop";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { Logger } from "@/utils/Logger";
import { DataPageDraftClient } from "./DataPageDraftClient/DataPageDraftClient";
import { hasLiveDataPageDraftGrant } from "./hasLiveDataPageDraftGrant";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DataPageDraft,
  DataPageDraftSummary,
} from "./DataPageDraftClient/DataPageDraftClient";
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

async function _canReadDesktopDraft(
  options: Readonly<{ dataPageId: DataPage.Id; expectedAccountId: User.Id }>,
): Promise<boolean> {
  const { dataPageId, expectedAccountId } = options;
  if ((await AuthClient.getCurrentSession())?.user.id !== expectedAccountId) {
    throw new Error("The account changed before the draft authorization check");
  }
  const hasGrant = await hasLiveDataPageDraftGrant(dataPageId).catch(
    (error: unknown) => {
      Logger.error(error, { devMsg: "Could not verify access to the draft" });
      return false;
    },
  );
  if ((await AuthClient.getCurrentSession())?.user.id !== expectedAccountId) {
    throw new Error("The account changed during the draft authorization check");
  }
  return hasGrant;
}

/** Reads a draft afresh when its preview opens under the authorized account. */
export function useDataPageDraft(
  options: Readonly<{ dataPageId: DataPage.Id; expectedAccountId: User.Id }>,
): UseQueryResult<DataPageDraft | null> {
  const { dataPageId, expectedAccountId } = options;
  const user = useCurrentUser();
  const [, , result] = useQuery({
    queryKey: [
      ...dataPageDraftKeys.draft(dataPageId),
      expectedAccountId,
      "reader",
    ],
    queryFn: async ({ signal }) => {
      if (isDesktop() && !(await _canReadDesktopDraft(options))) {
        return null;
      }
      signal.throwIfAborted();
      const draft = await DataPageDraftClient.getDraft(options);
      signal.throwIfAborted();
      return draft ?? null;
    },
    enabled: user?.id === expectedAccountId,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    networkMode: "always",
    meta: { persist: false },
  });
  return result;
}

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
