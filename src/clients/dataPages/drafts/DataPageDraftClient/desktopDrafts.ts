import { z } from "zod";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { CopyNeedsWebError } from "./CopyNeedsWebError";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { AuthChangeEvent } from "@supabase/supabase-js";
import type { DataPageDraftClientApi, DataPageDraftClientDependencies, SaveDraftOptions, SaveDraftResult } from "./DataPageDraftClient.types";

const DraftRow = z.object({
  data_page_id: z.string(), document: z.string(), revision: z.number(),
  updated_at: z.string(), updated_by: z.string().nullable(),
});
const SummaryRow = z.object({
  data_page_id: z.string(), title: z.string().nullable(), revision: z.number(), updated_at: z.string(),
});

type AccountRequest = {
  accountId: string | undefined;
  generation: number;
};

function _makeOwnerGuard(accountId: string) {
  return {
    // The unchanged marker takes a write lock before any page mutation.
    sql: 'update "_data_page_drafts_owner" set "account_id" = "account_id" where "singleton" = 1 and "account_id" = ?',
    params: [accountId],
  };
}

function _makeSaveTransaction(
  options: Readonly<SaveDraftOptions & { accountId: string }>,
): Parameters<DataPageDraftClientDependencies["transaction"]>[0] {
  const now = new Date().toISOString();
  const json = JSON.stringify(DataPageDocument.toJson(options.document));
  const title = options.document.header.title.trim();
  return {
    statements: [
      _makeOwnerGuard(options.accountId),
      options.expectedRevision === 0 ? {
        sql: `insert into "data_pages__drafts" ("data_page_id", "document", "revision", "original_config", "updated_at", "updated_by")
          select "id", ?, 1, nullif("config", '{}'), ?, ? from "data_pages" where changes() = 1 and "id" = ?
          on conflict ("data_page_id") do nothing`,
        params: [json, now, options.accountId, options.dataPageId],
      } : {
        sql: `update "data_pages__drafts" set "document" = ?, "revision" = "revision" + 1, "updated_at" = ?, "updated_by" = ?
          where changes() = 1 and "data_page_id" = ? and "revision" = ?`,
        params: [json, now, options.accountId, options.dataPageId, options.expectedRevision],
      },
      {
        // IPC runs consecutive statements on the same SQLite connection.
        // A matching next revision alone cannot prove this save succeeded.
        sql: `update "data_pages" set "name" = ?, "updated_at" = ?
          where changes() = 1 and "id" = ? and "visibility" = 'draft'
            and "snapshot_transition_kind" is null and "name" <> ? and ? <> ''`,
        params: [title, now, options.dataPageId, title, title],
      },
    ],
  };
}

/** Creates draft access to the signed-in account's local SQLite mirror. */
export function createDesktopDrafts(
  dependencies: Readonly<DataPageDraftClientDependencies>,
): {
  createRequest: () => DataPageDraftClientApi;
  saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"];
} {
  const pageAccounts = new Map<DataPage.Id, string>();
  let currentAccountId: string | undefined;
  let accountGeneration = 0;
  let hasKnownAccount = false;
  let subscribed = false;

  const rememberAccount = (options: { accountId: string | undefined; event?: AuthChangeEvent }) => {
    // Desktop emits SIGNED_IN only on sign-in. It can invalidate a request
    // before the first session lookup has established an account.
    if (
      options.event === "SIGNED_OUT" ||
      ((hasKnownAccount || options.event === "SIGNED_IN") && currentAccountId !== options.accountId)
    ) {
      accountGeneration += 1;
      pageAccounts.clear();
    }
    if (options.accountId !== undefined) {
      hasKnownAccount = true;
    }
    currentAccountId = options.accountId;
  };

  const assertRequestAccount = (request: Readonly<AccountRequest>) => {
    if (request.generation !== accountGeneration ||
      (request.accountId !== undefined && request.accountId !== currentAccountId)) {
      throw new Error("The draft account changed during the request");
    }
  };

  const getUserId = async (request: Readonly<AccountRequest>) => {
    assertRequestAccount(request);
    const session = await dependencies.getCurrentSession();
    // A late lookup must not replace an account learned from a newer auth event.
    assertRequestAccount(request);
    rememberAccount({ accountId: session?.user.id });
    assertRequestAccount(request);
    if (session === undefined) {
      throw new Error("A signed-in account is required for draft requests");
    }
    return session.user.id;
  };

  const assertTransactionOwner = (results: Array<{ changes: number }>) => {
    if (results[0]?.changes !== 1) {
      pageAccounts.clear();
      throw new Error("The local draft mirror belongs to another account");
    }
  };

  const readOwnedRows = async (options: {
    account: AccountRequest & { accountId: string };
    sql: string;
    params: unknown[];
  }) => {
    assertRequestAccount(options.account);
    const { rows } = await dependencies.sqliteTransport.query({ sql: options.sql, params: options.params });
    assertRequestAccount(options.account);
    if (rows[0]?.draft_account_id !== options.account.accountId) {
      pageAccounts.clear();
      throw new Error("The local draft mirror belongs to another account");
    }
    await getUserId(options.account);
    assertRequestAccount(options.account);
    return rows.filter((row) => row.data_page_id !== null);
  };

  const saveDraft = async (options: Readonly<SaveDraftOptions>, scope: Readonly<AccountRequest>): Promise<SaveDraftResult> => {
    const userId = await getUserId(scope);
    if (options.expectedAccountId !== undefined && options.expectedAccountId !== userId) {
      throw new Error("The editor's account is no longer signed in");
    }
    const account = { accountId: userId, generation: scope.generation };
    const { results } = await dependencies.transaction(_makeSaveTransaction({ ...options, accountId: userId }));
    assertRequestAccount(account);
    assertTransactionOwner(results);
    await getUserId(account);
    assertRequestAccount(account);
    if (results[1]?.changes === 1) {
      pageAccounts.set(options.dataPageId, userId);
      return { status: "saved", revision: options.expectedRevision + 1 };
    }
    return { status: "stale" };
  };

  const saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"] = (options) => {
    const accountId = pageAccounts.get(options.dataPageId);
    if (accountId === undefined ||
      (options.expectedAccountId !== undefined && options.expectedAccountId !== accountId)) {
      return false;
    }
    try {
      return dependencies.handoffTransaction(_makeSaveTransaction({ ...options, accountId }));
    } catch {
      return false;
    }
  };

  const createRequest = (): DataPageDraftClientApi => {
    if (!subscribed) {
      dependencies.onAuthStateChange((event, session) => {
        rememberAccount({ accountId: session?.user.id, event });
      });
      subscribed = true;
    }
    const scope = { accountId: currentAccountId, generation: accountGeneration };
    return {
    getDraft: async ({ dataPageId }) => {
      const accountId = await getUserId(scope);
      const rows = await readOwnedRows({
        account: { accountId, generation: scope.generation },
        sql: `select o."account_id" as "draft_account_id", d."data_page_id", d."document", d."revision", d."updated_at", d."updated_by"
          from "_data_page_drafts_owner" o left join "data_pages__drafts" d
            on d."data_page_id" = ? and o."account_id" = ? where o."singleton" = 1`,
        params: [dataPageId, accountId],
      });
      assertRequestAccount(scope);
      if (rows[0] === undefined) {
        return undefined;
      }
      const row = DraftRow.parse(rows[0]);
      pageAccounts.set(dataPageId, accountId);
      return {
        dataPageId: row.data_page_id as DataPage.Id,
        document: JSON.parse(row.document) as unknown,
        revision: row.revision,
        updatedAt: row.updated_at,
        updatedBy: (row.updated_by ?? undefined) as User.Id | undefined,
      };
    },
    isCreatedLocally: async ({ dataPageId, expectedAccountId }) => {
      const accountId = await getUserId(scope);
      if (accountId !== expectedAccountId) {
        throw new Error("The editor's account is no longer signed in");
      }
      const rows = await readOwnedRows({
        account: { accountId, generation: scope.generation },
        sql: `select o."account_id" as "draft_account_id", p."data_page_id"
          from "_data_page_drafts_owner" o left join "_data_pages_local" p
            on p."data_page_id" = ? and p."account_id" = o."account_id"
          where o."singleton" = 1`,
        params: [dataPageId],
      });
      assertRequestAccount(scope);
      return rows.length > 0;
    },
    hasDraft: async ({ dataPageId }) => {
      const accountId = await getUserId(scope);
      const rows = await readOwnedRows({
        account: { accountId, generation: scope.generation },
        sql: `select o."account_id" as "draft_account_id", d."data_page_id"
          from "_data_page_drafts_owner" o left join "data_pages__drafts" d
            on d."data_page_id" = ? and o."account_id" = ? where o."singleton" = 1`,
        params: [dataPageId, accountId],
      });
      assertRequestAccount(scope);
      return rows.length > 0;
    },
    getDraftSummaries: async ({ workspaceId }) => {
      const accountId = await getUserId(scope);
      const rows = await readOwnedRows({
        account: { accountId, generation: scope.generation },
        sql: `select o."account_id" as "draft_account_id", d.* from "_data_page_drafts_owner" o left join (
            select d."data_page_id", d."revision", d."updated_at", json_extract(d."document", '$.header.title') as "title"
            from "data_pages__drafts" d join "data_pages" p on p."id" = d."data_page_id" where p."workspace_id" = ?
          ) d on o."account_id" = ? where o."singleton" = 1`,
        params: [workspaceId, accountId],
      });
      assertRequestAccount(scope);
      return rows.map((value) => {
        const row = SummaryRow.parse(value);
        return { dataPageId: row.data_page_id as DataPage.Id, title: row.title ?? "", revision: row.revision, updatedAt: row.updated_at };
      });
    },
    saveDraft: (options) => saveDraft(options, scope),
    createPage: async (options) => {
      const userId = await getUserId(scope);
      const account = { accountId: userId, generation: scope.generation };
      const { rows } = await dependencies.sqliteTransport.query({
        sql: 'select "id" from "user_profiles" where "user_id" = ? and "workspace_id" = ?',
        params: [userId, options.workspaceId],
      });
      assertRequestAccount(account);
      const profileId = z.string().parse(rows[0]?.id);
      const dataPageId = crypto.randomUUID() as DataPage.Id;
      const now = new Date().toISOString();
      const { results } = await dependencies.transaction({
        statements: [
          _makeOwnerGuard(userId),
          {
            sql: `insert into "data_pages" ("id", "workspace_id", "owner_id", "owner_profile_id", "name", "config", "created_at", "updated_at")
              select ?, ?, ?, ?, ?, '{}', ?, ? where changes() = 1`,
            params: [dataPageId, options.workspaceId, userId, profileId, options.name.trim(), now, now],
          },
          {
            sql: `insert into "data_pages__drafts" ("data_page_id", "document", "revision", "original_config", "updated_at", "updated_by")
              select ?, ?, 1, null, ?, ? where changes() = 1`,
            params: [dataPageId, JSON.stringify(DataPageDocument.toJson(options.document)), now, userId],
          },
          {
            sql: `insert into "_data_pages_local" ("data_page_id", "account_id")
              select ?, ? where changes() = 1`,
            params: [dataPageId, userId],
          },
        ],
      });
      assertRequestAccount(account);
      assertTransactionOwner(results);
      await getUserId(account);
      assertRequestAccount(account);
      pageAccounts.set(dataPageId, userId);
      return dataPageId;
    },
    createPageCopy: async () => {
      throw new CopyNeedsWebError();
    },
    saveDraftWhileClosing,
    };
  };
  return { createRequest, saveDraftWhileClosing };
}
