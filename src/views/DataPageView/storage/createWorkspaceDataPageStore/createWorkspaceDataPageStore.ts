import { hashKey } from "@tanstack/react-query";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { Logger } from "@/utils/Logger";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageDraftClientApi } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";
import type { DataPageStore, SaveDataPageResult } from "@/views/DataPageView/storage/DataPageStore.types";
import type { QueryClient } from "@tanstack/react-query";

type WorkspaceDataPageStoreOptions = {
  dataPageId: DataPage.Id;
  workspaceId: Workspace.Id;
  /** The authenticated account that opened this editor. */
  accountId: User.Id;
  queryClient: QueryClient;
  client?: Pick<DataPageDraftClientApi, "getDraft" | "saveDraft" | "saveDraftWhileClosing">;
  getCurrentAccountId?: () => Promise<User.Id | undefined>;
};

/**
 * Keeps one workspace editor's draft under the account that opened it.
 * Unanswered saves are reconciled before a newer revision stops the editor.
 */
export function createWorkspaceDataPageStore(
  options: Readonly<WorkspaceDataPageStoreOptions>,
): DataPageStore {
  const {
    dataPageId, workspaceId, accountId, queryClient,
    client = DataPageDraftClient,
    getCurrentAccountId = async () => (await AuthClient.getCurrentSession())?.user.id as User.Id | undefined,
  } = options;
  let unconfirmed: string[] = [];
  let expired = false;

  const isCurrentAccount = async () => {
    if (!expired && await getCurrentAccountId() !== accountId) {
      expired = true;
      unconfirmed = [];
    }
    return !expired;
  };
  const refreshLists = () => {
    void queryClient.invalidateQueries({ queryKey: DataPageClient.QueryKeys.getAll() });
    void queryClient.invalidateQueries({ queryKey: dataPageDraftKeys.summaries(workspaceId) });
  };
  const save = async (document: DataPageDocument.T, revision: number): Promise<SaveDataPageResult> => {
    // Stored JSON may have the same keys in a different order.
    const sent = hashKey([DataPageDocument.toJson(document)]);
    try {
      if (!await isCurrentAccount()) {
        return { status: "stale" };
      }
      const result = await client.saveDraft({
        dataPageId, document, expectedRevision: revision, expectedAccountId: accountId,
      });
      if (!await isCurrentAccount()) {
        return { status: "stale" };
      }
      if (result.status === "saved") {
        unconfirmed = [];
        refreshLists();
        return result;
      }
      const stored = await client.getDraft({ dataPageId });
      if (!await isCurrentAccount()) {
        return { status: "stale" };
      }
      if (stored === undefined || stored.revision <= revision) {
        // An offline read may only have the older cached draft.
        return { status: "failed" };
      }
      const storedHash = hashKey([stored.document]);
      if (stored.revision !== revision + 1 || !unconfirmed.includes(storedHash)) {
        return { status: "stale" };
      }
      unconfirmed = [];
      if (storedHash === sent) {
        refreshLists();
        return { status: "saved", revision: stored.revision };
      }
      return await save(document, stored.revision);
    } catch (error) {
      if (!await isCurrentAccount()) {
        return { status: "stale" };
      }
      unconfirmed = [...unconfirmed, sent];
      Logger.warn("The page could not be saved", { dataPageId, error });
      return { status: "failed" };
    }
  };
  return {
    load: async () => {
      if (!await isCurrentAccount()) {
        throw new Error("The page's account is no longer signed in");
      }
      // Workbox owns the account-scoped offline copy of the draft.
      const draft = await client.getDraft({ dataPageId });
      if (!await isCurrentAccount()) {
        throw new Error("The page's account is no longer signed in");
      }
      if (draft === undefined) {
        throw new Error("The page has no readable draft");
      }
      return {
        ...DataPageDocument.fromJson(draft.document, { isGadgetReadable }),
        revision: draft.revision,
      };
    },
    save,
    saveWhileClosing: (document, revision) => {
      if (expired) {
        return false;
      }
      const sent = hashKey([DataPageDocument.toJson(document)]);
      const handedOver = client.saveDraftWhileClosing({
        dataPageId, document, expectedRevision: revision, expectedAccountId: accountId,
      });
      if (handedOver) {
        unconfirmed = [...unconfirmed, sent];
      }
      return handedOver;
    },
  };
}
