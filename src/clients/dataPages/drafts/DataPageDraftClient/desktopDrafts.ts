import { z } from "zod";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { CopyNeedsWebError } from "./CopyNeedsWebError";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageDraftClientApi, DataPageDraftClientDependencies, SaveDraftOptions, SaveDraftResult } from "./DataPageDraftClient.types";

const DraftRow = z.object({
  data_page_id: z.string(), document: z.string(), revision: z.number(),
  updated_at: z.string(), updated_by: z.string().nullable(),
});
const SummaryRow = z.object({
  data_page_id: z.string(), title: z.string().nullable(), revision: z.number(), updated_at: z.string(),
});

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
): DataPageDraftClientApi {
  const pageAccounts = new Map<DataPage.Id, string>();
  let currentAccountId: string | undefined;
  const getUserId = async () => {
    const session = await dependencies.getCurrentSession();
    if (currentAccountId !== session?.user.id) {
      currentAccountId = session?.user.id;
      pageAccounts.clear();
    }
    if (session === undefined) {
      throw new Error("A signed-in account is required for draft requests");
    }
    return session.user.id;
  };

  const assertCurrentAccount = async (accountId: string) => {
    if (await getUserId() !== accountId) {
      throw new Error("The draft account changed during the request");
    }
  };

  const assertTransactionOwner = (results: Array<{ changes: number }>) => {
    if (results[0]?.changes !== 1) {
      pageAccounts.clear();
      throw new Error("The local draft mirror belongs to another account");
    }
  };

  const readOwnedRows = async (options: {
    accountId: string;
    sql: string;
    params: unknown[];
  }) => {
    const { rows } = await dependencies.sqliteTransport.query({ sql: options.sql, params: options.params });
    if (rows[0]?.draft_account_id !== options.accountId) {
      pageAccounts.clear();
      throw new Error("The local draft mirror belongs to another account");
    }
    await assertCurrentAccount(options.accountId);
    return rows.filter((row) => row.data_page_id !== null);
  };

  const saveDraft = async (options: Readonly<SaveDraftOptions>): Promise<SaveDraftResult> => {
    const userId = await getUserId();
    const { results } = await dependencies.transaction(_makeSaveTransaction({ ...options, accountId: userId }));
    assertTransactionOwner(results);
    await assertCurrentAccount(userId);
    if (results[1]?.changes === 1) {
      pageAccounts.set(options.dataPageId, userId);
      return { status: "saved", revision: options.expectedRevision + 1 };
    }
    return { status: "stale" };
  };

  return {
    getDraft: async ({ dataPageId }) => {
      const accountId = await getUserId();
      const rows = await readOwnedRows({
        accountId,
        sql: `select o."account_id" as "draft_account_id", d."data_page_id", d."document", d."revision", d."updated_at", d."updated_by"
          from "_data_page_drafts_owner" o left join "data_pages__drafts" d
            on d."data_page_id" = ? and o."account_id" = ? where o."singleton" = 1`,
        params: [dataPageId, accountId],
      });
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
    hasDraft: async ({ dataPageId }) => {
      const accountId = await getUserId();
      const rows = await readOwnedRows({
        accountId,
        sql: `select o."account_id" as "draft_account_id", d."data_page_id"
          from "_data_page_drafts_owner" o left join "data_pages__drafts" d
            on d."data_page_id" = ? and o."account_id" = ? where o."singleton" = 1`,
        params: [dataPageId, accountId],
      });
      return rows.length > 0;
    },
    getDraftSummaries: async ({ workspaceId }) => {
      const accountId = await getUserId();
      const rows = await readOwnedRows({
        accountId,
        sql: `select o."account_id" as "draft_account_id", d.* from "_data_page_drafts_owner" o left join (
            select d."data_page_id", d."revision", d."updated_at", json_extract(d."document", '$.header.title') as "title"
            from "data_pages__drafts" d join "data_pages" p on p."id" = d."data_page_id" where p."workspace_id" = ?
          ) d on o."account_id" = ? where o."singleton" = 1`,
        params: [workspaceId, accountId],
      });
      return rows.map((value) => {
        const row = SummaryRow.parse(value);
        return { dataPageId: row.data_page_id as DataPage.Id, title: row.title ?? "", revision: row.revision, updatedAt: row.updated_at };
      });
    },
    saveDraft,
    createPage: async (options) => {
      const userId = await getUserId();
      const { rows } = await dependencies.sqliteTransport.query({
        sql: 'select "id" from "user_profiles" where "user_id" = ? and "workspace_id" = ?',
        params: [userId, options.workspaceId],
      });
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
        ],
      });
      assertTransactionOwner(results);
      await assertCurrentAccount(userId);
      pageAccounts.set(dataPageId, userId);
      return dataPageId;
    },
    createPageCopy: async () => {
      throw new CopyNeedsWebError();
    },
    saveDraftWhileClosing: (options) => {
      const accountId = pageAccounts.get(options.dataPageId);
      if (accountId === undefined) {
        return false;
      }
      try {
        return dependencies.handoffTransaction(_makeSaveTransaction({ ...options, accountId }));
      } catch {
        return false;
      }
    },
  };
}
