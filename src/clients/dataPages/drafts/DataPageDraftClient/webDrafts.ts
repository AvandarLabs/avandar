import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import type { DataPageDraftClientApi, DataPageDraftClientDependencies, DataPageDraftSummary, SaveDraftOptions } from "./DataPageDraftClient.types";

const MAX_BYTES_WHILE_CLOSING = 60_000;
const SUMMARY_PAGE_SIZE = 1_000;

type PageRequest = {
  db: AvaSupabaseDBClient;
  accountId: string;
  accountGeneration: number;
  accessToken: string;
};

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
): {
  createRequest: () => DataPageDraftClientApi;
  saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"];
} {
  let lastAccessToken: string | undefined;
  let currentAccountId: string | undefined;
  // Token refresh preserves a pending page request's account ownership.
  let authGeneration = 0;
  let accountGeneration = 0;
  let hasKnownAccount = false;
  let subscribed = false;
  const pageAccounts = new Map<DataPage.Id, string>();

  const rememberSession = (options: { session: Session | null; event?: AuthChangeEvent }) => {
    const { session, event } = options;
    // SIGNED_IN can arrive before INITIAL_SESSION. A pending request cannot
    // assume that the newly signed-in account was its original caller.
    if (
      event === "SIGNED_OUT" ||
      ((hasKnownAccount || event === "SIGNED_IN") && currentAccountId !== session?.user.id)
    ) {
      accountGeneration += 1;
      pageAccounts.clear();
    }
    if (session !== null) {
      hasKnownAccount = true;
    }
    currentAccountId = session?.user.id;
    lastAccessToken = session?.access_token;
  };

  const getDb = () => {
    const db = dependencies.getDbClient();
    if (!subscribed) {
      db.auth.onAuthStateChange((event, session) => {
        authGeneration += 1;
        rememberSession({ session, event });
      });
      subscribed = true;
    }
    return db;
  };

  const getPageRequest = async (options: {
    db: AvaSupabaseDBClient;
    startingAccountGeneration: number;
  }): Promise<PageRequest> => {
    const { db, startingAccountGeneration } = options;
    const generation = authGeneration;
    if (startingAccountGeneration !== accountGeneration) {
      throw new Error("The account changed during the draft request");
    }
    const { data: { session }, error } = await db.auth.getSession();
    if (error) {
      throw error;
    }
    if (generation !== authGeneration) {
      // Keep a token already refreshed for this account, but reject setup
      // that outlived the account even if it returns the new session.
      if (session === null || currentAccountId !== session.user.id) {
        throw new Error("The account changed during the draft request");
      }
    } else {
      rememberSession({ session });
    }
    if (startingAccountGeneration !== accountGeneration) {
      throw new Error("The account changed during the draft request");
    }
    if (session === null) {
      throw new Error("A signed-in account is required for draft requests");
    }
    // Builders receive this token explicitly so a shared client's later
    // session change cannot send the document as another account.
    return {
      db,
      accountId: session.user.id,
      accountGeneration,
      accessToken: lastAccessToken ?? session.access_token,
    };
  };

  const assertRequestAccount = (request: Readonly<PageRequest>) => {
    if (request.accountId !== currentAccountId || request.accountGeneration !== accountGeneration) {
      throw new Error("The account changed during the draft request");
    }
  };

  const rememberPageAccount = (dataPageId: DataPage.Id, request: Readonly<PageRequest>) => {
    assertRequestAccount(request);
    pageAccounts.set(dataPageId, request.accountId);
  };

  const saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"] = (options) => {
    try {
      if (navigator.onLine === false) {
        return false;
      }
      const body = JSON.stringify(_getSaveArguments(options));
      if (
        lastAccessToken === undefined || currentAccountId === undefined ||
        (options.expectedAccountId !== undefined && options.expectedAccountId !== currentAccountId) ||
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
    } catch {
      return false;
    }
  };

  const createRequest = (): DataPageDraftClientApi => {
    const db = getDb();
    const startingAccountGeneration = accountGeneration;
    const getRequest = () => getPageRequest({ db, startingAccountGeneration });
    return {
    getDraft: async ({ dataPageId }) => {
      const request = await getRequest();
      assertRequestAccount(request);
      const { data } = await request.db
        .from("data_pages__drafts")
        .select("data_page_id, document, revision, updated_at, updated_by")
        .eq("data_page_id", dataPageId)
        .maybeSingle()
        .setHeader("Authorization", `Bearer ${request.accessToken}`)
        .throwOnError();
      assertRequestAccount(request);
      if (data !== null) {
        rememberPageAccount(data.data_page_id as DataPage.Id, request);
      }
      return data === null ? undefined : {
        dataPageId: data.data_page_id as DataPage.Id,
        document: data.document,
        revision: data.revision,
        updatedAt: data.updated_at,
        updatedBy: (data.updated_by ?? undefined) as User.Id | undefined,
      };
    },
    isCreatedLocally: async () => false,
    hasDraft: async ({ dataPageId }) => {
      const request = await getRequest();
      assertRequestAccount(request);
      const { data } = await request.db
        .from("data_pages__drafts")
        .select("data_page_id")
        .eq("data_page_id", dataPageId)
        .maybeSingle()
        .setHeader("Authorization", `Bearer ${request.accessToken}`)
        .throwOnError();
      assertRequestAccount(request);
      return data !== null;
    },
    getDraftSummaries: async ({ workspaceId }) => {
      const request = await getRequest();
      const summaries: DataPageDraftSummary[] = [];
      let lastId: string | undefined;
      while (true) {
        assertRequestAccount(request);
        const query = request.db
          .from("data_pages__drafts")
          .select("data_page_id, revision, updated_at, title:document->header->>title, data_pages!inner(workspace_id)")
          .eq("data_pages.workspace_id", workspaceId)
          .order("data_page_id", { ascending: true });
        const page = lastId === undefined ? query : query.gt("data_page_id", lastId);
        const { data } = await page
          .limit(SUMMARY_PAGE_SIZE)
          .setHeader("Authorization", `Bearer ${request.accessToken}`)
          .throwOnError();
        assertRequestAccount(request);
        const nextId = data.at(-1)?.data_page_id;
        if (nextId !== undefined && lastId !== undefined && nextId <= lastId) {
          throw new Error("The draft summary pagination cursor did not advance");
        }
        summaries.push(...data.map((row) => ({
          dataPageId: row.data_page_id as DataPage.Id,
          title: row.title ?? "",
          revision: row.revision,
          updatedAt: row.updated_at,
        })));
        if (data.length < SUMMARY_PAGE_SIZE) {
          return summaries;
        }
        lastId = nextId;
      }
    },
    saveDraft: async (options) => {
      const request = await getRequest();
      if (options.expectedAccountId !== undefined && options.expectedAccountId !== request.accountId) {
        throw new Error("The editor's account is no longer signed in");
      }
      rememberPageAccount(options.dataPageId, request);
      const { data: revision, error } = await request.db
        .rpc("rpc_data_pages__save_draft", _getSaveArguments(options))
        .setHeader("Authorization", `Bearer ${request.accessToken}`);
      assertRequestAccount(request);
      if (error?.hint === "stale_draft") {
        return { status: "stale" };
      }
      if (error) {
        throw error;
      }
      return { status: "saved", revision };
    },
    createPage: async (options) => {
      const request = await getRequest();
      assertRequestAccount(request);
      const { data } = await request.db.rpc("rpc_data_pages__create", {
        p_workspace_id: options.workspaceId,
        p_name: options.name,
        p_document: DataPageDocument.toJson(options.document),
      }).setHeader("Authorization", `Bearer ${request.accessToken}`).throwOnError();
      rememberPageAccount(data as DataPage.Id, request);
      return data as DataPage.Id;
    },
    createPageCopy: async (options) => {
      const request = await getRequest();
      if (options.expectedAccountId !== undefined && options.expectedAccountId !== request.accountId) {
        throw new Error("The editor's account is no longer signed in");
      }
      assertRequestAccount(request);
      const { data } = await request.db.rpc("rpc_data_pages__create_copy", {
        p_source_data_page_id: options.sourceDataPageId,
        p_name: options.name,
        p_document: options.document === undefined ? null : DataPageDocument.toJson(options.document),
      }).setHeader("Authorization", `Bearer ${request.accessToken}`).throwOnError();
      rememberPageAccount(data as DataPage.Id, request);
      return data as DataPage.Id;
    },
    saveDraftWhileClosing,
    };
  };
  return { createRequest, saveDraftWhileClosing };
}
