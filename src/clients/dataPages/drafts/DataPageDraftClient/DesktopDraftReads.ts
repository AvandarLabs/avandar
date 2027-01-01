import { z } from "zod";
import { isDataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageDraftClientApi } from "./DataPageDraftClient.types";
import type { DesktopDraftRequest } from "./desktopDrafts";

const DraftRow = z.object({
  data_page_id: z.string(),
  document: z.string(),
  revision: z.number(),
  updated_at: z.string(),
  updated_by: z.string().nullable(),
  page_type: z.string().nullish(),
});
const SummaryRow = z.object({
  data_page_id: z.string(),
  title: z.string().nullable(),
  revision: z.number(),
  updated_at: z.string(),
});

function _getDraftSql(includePageType: boolean | undefined): string {
  const pageTypeColumn = includePageType ? ', p."page_type"' : "";
  const pageJoin = includePageType
    ? 'left join "data_pages" p on p."id" = d."data_page_id"'
    : "";
  return `select o."account_id" as "draft_account_id", d."data_page_id", d."document",
      d."revision", d."updated_at", d."updated_by"${pageTypeColumn}
    from "_data_page_drafts_owner" o left join "data_pages__drafts" d
      on d."data_page_id" = ? and o."account_id" = ?
    ${pageJoin}
    where o."singleton" = 1`;
}

async function _getDraft(
  params: Readonly<{
    request: Readonly<DesktopDraftRequest>;
    options: Parameters<DataPageDraftClientApi["getDraft"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["getDraft"]> {
  const { request, options } = params;
  const {
    getUserId,
    scope,
    readOwnedRows,
    assertRequestAccount,
    pageAccounts,
  } = request;
  const { dataPageId, includePageType, expectedAccountId } = options;
  const accountId = await getUserId(scope);
  if (expectedAccountId !== undefined && expectedAccountId !== accountId) {
    throw new Error("The editor's account is no longer signed in");
  }
  const rows = await readOwnedRows({
    account: { accountId, generation: scope.generation },
    sql: _getDraftSql(includePageType),
    params: [dataPageId, accountId],
  });
  assertRequestAccount(scope);
  if (rows[0] === undefined) {
    return undefined;
  }
  const row = DraftRow.parse(rows[0]);
  pageAccounts.set(dataPageId, accountId);
  const pageType = row.page_type;
  return {
    dataPageId: row.data_page_id as DataPage.Id,
    document: JSON.parse(row.document) as unknown,
    revision: row.revision,
    updatedAt: row.updated_at,
    updatedBy: (row.updated_by ?? undefined) as User.Id | undefined,
    ...(includePageType && isDataPageType(pageType) ? { pageType } : {}),
  };
}

async function _isCreatedLocally(
  params: Readonly<{
    request: Readonly<DesktopDraftRequest>;
    options: Parameters<DataPageDraftClientApi["isCreatedLocally"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["isCreatedLocally"]> {
  const { request, options } = params;
  const { getUserId, scope, readOwnedRows, assertRequestAccount } = request;
  const { dataPageId, expectedAccountId } = options;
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
}

async function _hasDraft(
  params: Readonly<{
    request: Readonly<DesktopDraftRequest>;
    options: Parameters<DataPageDraftClientApi["hasDraft"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["hasDraft"]> {
  const { request, options } = params;
  const { getUserId, scope, readOwnedRows, assertRequestAccount } = request;
  const { dataPageId } = options;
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
}

async function _getDraftSummaries(
  params: Readonly<{
    request: Readonly<DesktopDraftRequest>;
    options: Parameters<DataPageDraftClientApi["getDraftSummaries"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["getDraftSummaries"]> {
  const { request, options } = params;
  const { getUserId, scope, readOwnedRows, assertRequestAccount } = request;
  const { workspaceId } = options;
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
    return {
      dataPageId: row.data_page_id as DataPage.Id,
      title: row.title ?? "",
      revision: row.revision,
      updatedAt: row.updated_at,
    };
  });
}

async function _getLocalDrafts({
  request,
}: {
  request: Readonly<DesktopDraftRequest>;
}): ReturnType<DataPageDraftClientApi["getLocalDrafts"]> {
  const { getUserId, scope, readOwnedRows, assertRequestAccount } = request;
  const accountId = await getUserId(scope);
  const rows = await readOwnedRows({
    account: { accountId, generation: scope.generation },
    sql: `select o."account_id" as "draft_account_id", d."data_page_id", d."document"
      from "_data_page_drafts_owner" o left join "data_pages__drafts" d
        on o."account_id" = ? where o."singleton" = 1`,
    params: [accountId],
  });
  assertRequestAccount(scope);
  const result = new Map<DataPage.Id, unknown>();
  rows.forEach((row) => {
    if (
      typeof row.data_page_id !== "string" ||
      typeof row.document !== "string"
    ) {
      return;
    }
    try {
      result.set(
        row.data_page_id as DataPage.Id,
        JSON.parse(row.document) as unknown,
      );
    } catch {
      // Skip a broken local document.
    }
  });
  return result;
}

/** Gives createDesktopDrafts its account-scoped reads from SQLite. */
export const DesktopDraftReads = {
  /** Reads the draft document from the requesting account's SQLite mirror. */
  getDraft: _getDraft,
  /** Checks whether the desktop account created this page offline. */
  isCreatedLocally: _isCreatedLocally,
  /** Checks SQLite for a draft without reading the document. */
  hasDraft: _hasDraft,
  /** Reads documents owned by the requesting account. */
  getLocalDrafts: _getLocalDrafts,
  /** Reads the requesting account's workspace draft summaries. */
  getDraftSummaries: _getDraftSummaries,
};
