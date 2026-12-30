import { hashKey } from "@tanstack/react-query";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isDesktop } from "$/platform/isDesktop";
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
  // Until a save succeeds the saver keeps sending its original revision.
  // Only unanswered writes against the current base can explain its successor.
  let pending: {
    editorRevision: number;
    expectedRevision: number;
    unconfirmed: Set<string>;
  } | undefined;
  const getPending = (revision: number) => {
    if (pending?.editorRevision !== revision) {
      pending = {
        editorRevision: revision,
        expectedRevision: revision,
        unconfirmed: new Set(),
      };
    }
    return pending;
  };
  let expired = false;
  let accountUnavailable = false;
  const getAccountFailure = async () => {
    if (!expired) {
      // A session lookup can fail offline. Only a known switch is permanent.
      const current = await getCurrentAccountId().catch(() => undefined);
      accountUnavailable = current === undefined;
      if (current !== undefined && current !== accountId) {
        expired = true;
        pending = undefined;
      }
    }
    if (expired) {
      return { status: "stale" } as const;
    }
    return accountUnavailable ? { status: "failed" } as const : undefined;
  };
  const refreshLists = () => {
    void queryClient.invalidateQueries({ queryKey: DataPageClient.QueryKeys.getAll() });
    void queryClient.invalidateQueries({ queryKey: dataPageDraftKeys.summaries(workspaceId) });
  };
  const onFailure = (error: unknown) => {
    Logger.warn("The page could not be saved", { dataPageId, error });
    return undefined;
  };
  const save = async (document: DataPageDocument.T, revision: number): Promise<SaveDataPageResult> => {
    const beforeWrite = await getAccountFailure();
    if (beforeWrite) {
      return beforeWrite;
    }
    const attempt = getPending(revision);
    const { expectedRevision, unconfirmed } = attempt;
    // Stored JSON may have the same keys in a different order.
    const sent = hashKey([DataPageDocument.toJson(document)]);
    const result = await client.saveDraft({
      dataPageId, document, expectedRevision, expectedAccountId: accountId,
    }).catch(onFailure);
    const afterWrite = await getAccountFailure();
    if (result === undefined || afterWrite) {
      if (result?.status !== "stale") {
        unconfirmed.add(sent);
      }
      return afterWrite ?? { status: "failed" };
    }
    if (result.status === "saved") {
      pending = undefined;
      refreshLists();
      return result;
    }
    const stored = await client.getDraft({ dataPageId }).catch(onFailure);
    const afterRead = await getAccountFailure();
    if (afterRead) {
      return afterRead;
    }
    if (stored === undefined || stored.revision <= expectedRevision) {
      // An offline read may only have the older cached draft.
      return { status: "failed" };
    }
    // Another author can save identical content against the same revision.
    if (
      stored.revision !== expectedRevision + 1 ||
      stored.updatedBy !== accountId
    ) {
      return { status: "stale", updatedBy: stored.updatedBy };
    }
    const storedHash = hashKey([stored.document]);
    if (!unconfirmed.has(storedHash)) {
      return { status: "stale", updatedBy: stored.updatedBy };
    }
    refreshLists();
    if (storedHash === sent) {
      pending = undefined;
      return { status: "saved", revision: stored.revision };
    }
    attempt.expectedRevision = stored.revision;
    unconfirmed.clear();
    return save(document, revision);
  };
  return {
    requiresClosingSaveConfirmation: !isDesktop(),
    load: async () => {
      if (await getAccountFailure()) {
        throw new Error("The page's account is no longer signed in");
      }
      // Workbox owns the account-scoped offline copy of the draft.
      const draft = await client.getDraft({ dataPageId });
      if (await getAccountFailure()) {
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
      if (expired || accountUnavailable) {
        return false;
      }
      const { expectedRevision, unconfirmed } = getPending(revision);
      const sent = hashKey([DataPageDocument.toJson(document)]);
      const handedOver = client.saveDraftWhileClosing({
        dataPageId, document, expectedRevision, expectedAccountId: accountId,
      });
      if (handedOver) {
        unconfirmed.add(sent);
      }
      return handedOver;
    },
  };
}
