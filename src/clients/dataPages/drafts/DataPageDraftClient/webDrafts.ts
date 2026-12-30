import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageDraftClientApi, DataPageDraftClientDependencies, SaveDraftOptions } from "./DataPageDraftClient.types";

const MAX_BYTES_WHILE_CLOSING = 60_000;

function _getSaveArguments(options: Readonly<SaveDraftOptions>) {
  return {
    p_data_page_id: options.dataPageId,
    p_expected_revision: options.expectedRevision,
    p_document: DataPageDocument.toJson(options.document),
  };
}

/** Creates GET reads and atomic RPC writes for the web draft client. */
export function createWebDrafts(
  dependencies: Readonly<DataPageDraftClientDependencies>,
): DataPageDraftClientApi {
  let lastAccessToken: string | undefined;
  let currentAccountId: string | undefined;
  let authGeneration = 0;
  let subscribed = false;
  const pageAccounts = new Map<DataPage.Id, string>();

  const getDb = () => {
    const db = dependencies.getDbClient();
    if (!subscribed) {
      subscribed = true;
      db.auth.onAuthStateChange((_event, session) => {
        authGeneration += 1;
        currentAccountId = session?.user.id;
        lastAccessToken = session?.access_token;
        if (session === null) {
          pageAccounts.clear();
        }
      });
    }
    return db;
  };

  return {
    getDraft: async ({ dataPageId }) => {
      const { data } = await getDb()
        .from("data_pages__drafts")
        .select("data_page_id, document, revision, updated_at, updated_by")
        .eq("data_page_id", dataPageId)
        .maybeSingle()
        .throwOnError();
      return data === null ? undefined : {
        dataPageId: data.data_page_id as DataPage.Id,
        document: data.document,
        revision: data.revision,
        updatedAt: data.updated_at,
        updatedBy: (data.updated_by ?? undefined) as User.Id | undefined,
      };
    },
    hasDraft: async ({ dataPageId }) => {
      const { data } = await getDb()
        .from("data_pages__drafts")
        .select("data_page_id")
        .eq("data_page_id", dataPageId)
        .maybeSingle()
        .throwOnError();
      return data !== null;
    },
    getDraftSummaries: async ({ workspaceId }) => {
      const { data } = await getDb()
        .from("data_pages__drafts")
        .select("data_page_id, revision, updated_at, title:document->header->>title, data_pages!inner(workspace_id)")
        .eq("data_pages.workspace_id", workspaceId)
        .throwOnError();
      return data.map((row) => ({
        dataPageId: row.data_page_id as DataPage.Id,
        title: row.title ?? "",
        revision: row.revision,
        updatedAt: row.updated_at,
      }));
    },
    saveDraft: async (options) => {
      const db = getDb();
      const generation = authGeneration;
      const { data: { session }, error: sessionError } = await db.auth.getSession();
      if (sessionError) {
        throw sessionError;
      }
      // A session read started before sign-out must not restore its token.
      if (generation === authGeneration) {
        currentAccountId = session?.user.id;
        lastAccessToken = session?.access_token;
        if (session) {
          pageAccounts.set(options.dataPageId, session.user.id);
        }
      }
      const { data: revision, error } = await db.rpc("rpc_data_pages__save_draft", _getSaveArguments(options));
      if (error?.hint === "stale_draft") {
        return { status: "stale" };
      }
      if (error) {
        throw error;
      }
      return { status: "saved", revision };
    },
    createPage: async (options) => {
      const { data } = await getDb().rpc("rpc_data_pages__create", {
        p_workspace_id: options.workspaceId,
        p_name: options.name,
        p_document: DataPageDocument.toJson(options.document),
      }).throwOnError();
      return data as DataPage.Id;
    },
    createPageCopy: async (options) => {
      const { data } = await getDb().rpc("rpc_data_pages__create_copy", {
        p_source_data_page_id: options.sourceDataPageId,
        p_name: options.name,
        p_document: options.document === undefined ? null : DataPageDocument.toJson(options.document),
      }).throwOnError();
      return data as DataPage.Id;
    },
    saveDraftWhileClosing: (options) => {
      const body = JSON.stringify(_getSaveArguments(options));
      if (
        lastAccessToken === undefined || currentAccountId === undefined ||
        pageAccounts.get(options.dataPageId) !== currentAccountId ||
        new Blob([body]).size > MAX_BYTES_WHILE_CLOSING
      ) {
        return false;
      }
      void dependencies.fetch(`${dependencies.getApiUrl()}/rest/v1/rpc/rpc_data_pages__save_draft`, {
        method: "POST", keepalive: true, body,
        headers: {
          apikey: dependencies.getApiKey(),
          authorization: `Bearer ${lastAccessToken}`,
          "content-type": "application/json",
        },
      }).catch(() => {});
      return true;
    },
  };
}
