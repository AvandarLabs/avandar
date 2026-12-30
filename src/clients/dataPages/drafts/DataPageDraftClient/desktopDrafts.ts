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

/** Creates draft access to the signed-in account's local SQLite mirror. */
export function createDesktopDrafts(
  dependencies: Readonly<DataPageDraftClientDependencies>,
): DataPageDraftClientApi {
  const getUserId = async () => {
    const session = await dependencies.getCurrentSession();
    if (session === undefined) {
      throw new Error("A signed-in account is required for draft writes");
    }
    return session.user.id;
  };

  const saveDraft = async (options: Readonly<SaveDraftOptions>): Promise<SaveDraftResult> => {
    const userId = await getUserId();
    const now = new Date().toISOString();
    const json = JSON.stringify(DataPageDocument.toJson(options.document));
    const title = options.document.header.title.trim();
    const { results } = await dependencies.transaction({
      statements: [
        options.expectedRevision === 0 ? {
          sql: `insert into "data_pages__drafts" ("data_page_id", "document", "revision", "original_config", "updated_at", "updated_by")
            select "id", ?, 1, nullif("config", '{}'), ?, ? from "data_pages" where "id" = ?
            on conflict ("data_page_id") do nothing`,
          params: [json, now, userId, options.dataPageId],
        } : {
          sql: `update "data_pages__drafts" set "document" = ?, "revision" = "revision" + 1, "updated_at" = ?, "updated_by" = ?
            where "data_page_id" = ? and "revision" = ?`,
          params: [json, now, userId, options.dataPageId, options.expectedRevision],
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
    });
    return results[0]?.changes === 1
      ? { status: "saved", revision: options.expectedRevision + 1 }
      : { status: "stale" };
  };

  return {
    getDraft: async ({ dataPageId }) => {
      const { rows } = await dependencies.sqliteTransport.query({
        sql: 'select "data_page_id", "document", "revision", "updated_at", "updated_by" from "data_pages__drafts" where "data_page_id" = ?',
        params: [dataPageId],
      });
      if (rows[0] === undefined) {
        return undefined;
      }
      const row = DraftRow.parse(rows[0]);
      return {
        dataPageId: row.data_page_id as DataPage.Id,
        document: JSON.parse(row.document) as unknown,
        revision: row.revision,
        updatedAt: row.updated_at,
        updatedBy: (row.updated_by ?? undefined) as User.Id | undefined,
      };
    },
    hasDraft: async ({ dataPageId }) => {
      const { rows } = await dependencies.sqliteTransport.query({
        sql: 'select "data_page_id" from "data_pages__drafts" where "data_page_id" = ?',
        params: [dataPageId],
      });
      return rows.length > 0;
    },
    getDraftSummaries: async ({ workspaceId }) => {
      const { rows } = await dependencies.sqliteTransport.query({
        sql: `select d."data_page_id", d."revision", d."updated_at", json_extract(d."document", '$.header.title') as "title"
          from "data_pages__drafts" d join "data_pages" p on p."id" = d."data_page_id" where p."workspace_id" = ?`,
        params: [workspaceId],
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
      await dependencies.transaction({
        statements: [
          {
            sql: `insert into "data_pages" ("id", "workspace_id", "owner_id", "owner_profile_id", "name", "config", "created_at", "updated_at")
              values (?, ?, ?, ?, ?, '{}', ?, ?)`,
            params: [dataPageId, options.workspaceId, userId, profileId, options.name.trim(), now, now],
          },
          {
            sql: `insert into "data_pages__drafts" ("data_page_id", "document", "revision", "original_config", "updated_at", "updated_by")
              values (?, ?, 1, null, ?, ?)`,
            params: [dataPageId, JSON.stringify(DataPageDocument.toJson(options.document)), now, userId],
          },
        ],
      });
      return dataPageId;
    },
    createPageCopy: async () => {
      throw new CopyNeedsWebError();
    },
    saveDraftWhileClosing: (options) => {
      void saveDraft(options).catch(() => {});
      return true;
    },
  };
}
