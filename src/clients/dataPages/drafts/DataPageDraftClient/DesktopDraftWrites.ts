import { z } from "zod";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPage } from "$/models/DataPage/DataPage";
import type {
  DataPageDraftClientApi,
  DataPageDraftClientDependencies,
  SaveDraftOptions,
  SaveDraftResult,
} from "./DataPageDraftClient.types";
import type { DesktopDraftRequest } from "./desktopDrafts";

function _makeOwnerGuard(accountId: string) {
  return {
    // The unchanged marker takes a write lock before any page mutation.
    sql: 'update "_data_page_drafts_owner" set "account_id" = "account_id" where "singleton" = 1 and "account_id" = ?',
    params: [accountId],
  };
}

function _makePageMetadataUpdate({
  title,
  pageType,
  now,
  dataPageId,
}: {
  title: string;
  pageType: NonNullable<SaveDraftOptions["pageType"]> | null;
  now: string;
  dataPageId: DataPage.Id;
}) {
  return {
    // IPC runs consecutive statements on the same SQLite connection.
    // A matching next revision alone cannot prove this save succeeded.
    sql: `update "data_pages"
          set "name" = case
              when "visibility" = 'draft' then coalesce(nullif(?, ''), "name")
              else "name"
            end,
            "page_type" = coalesce(?, "page_type"),
            "updated_at" = ?
          where changes() = 1 and "id" = ? and "snapshot_transition_kind" is null
            and (
              "page_type" <> ?
              or ("visibility" = 'draft' and "name" <> ? and ? <> '')
            )`,
    params: [title, pageType, now, dataPageId, pageType, title, title],
  };
}

function _makeSaveTransaction(
  options: Readonly<SaveDraftOptions & { accountId: string }>,
): Parameters<DataPageDraftClientDependencies["transaction"]>[0] {
  const now = new Date().toISOString();
  const json = JSON.stringify(DataPageDocument.toJson(options.document));
  const title = options.document.header.title.trim();
  const pageType = options.pageType ?? null;
  return {
    statements: [
      _makeOwnerGuard(options.accountId),
      options.expectedRevision === 0
        ? {
            sql: `insert into "data_pages__drafts" ("data_page_id", "document", "revision", "original_config", "updated_at", "updated_by")
          select "id", ?, 1, nullif("config", '{}'), ?, ? from "data_pages" where changes() = 1 and "id" = ?
          on conflict ("data_page_id") do nothing`,
            params: [json, now, options.accountId, options.dataPageId],
          }
        : {
            sql: `update "data_pages__drafts" set "document" = ?, "revision" = "revision" + 1, "updated_at" = ?, "updated_by" = ?
          where changes() = 1 and "data_page_id" = ? and "revision" = ?`,
            params: [
              json,
              now,
              options.accountId,
              options.dataPageId,
              options.expectedRevision,
            ],
          },
      _makePageMetadataUpdate({
        title,
        pageType,
        now,
        dataPageId: options.dataPageId,
      }),
    ],
  };
}

type CreateTransactionArgs = {
  options: Parameters<DataPageDraftClientApi["createPage"]>[0];
  userId: string;
  profileId: string;
  dataPageId: DataPage.Id;
  now: string;
};

function _makeCreateTransaction(
  params: Readonly<CreateTransactionArgs>,
): Parameters<DataPageDraftClientDependencies["transaction"]>[0] {
  const { options, userId, profileId, dataPageId, now } = params;
  return {
    statements: [
      _makeOwnerGuard(userId),
      {
        sql: `insert into "data_pages" ("id", "workspace_id", "owner_id", "owner_profile_id", "name", "config", "page_type", "created_at", "updated_at")
        select ?, ?, ?, ?, ?, '{}', ?, ?, ? where changes() = 1`,
        params: [
          dataPageId,
          options.workspaceId,
          userId,
          profileId,
          options.name.trim(),
          options.pageType ?? "blank",
          now,
          now,
        ],
      },
      {
        sql: `insert into "data_pages__drafts" ("data_page_id", "document", "revision", "original_config", "updated_at", "updated_by")
        select ?, ?, 1, null, ?, ? where changes() = 1`,
        params: [
          dataPageId,
          JSON.stringify(DataPageDocument.toJson(options.document)),
          now,
          userId,
        ],
      },
      {
        sql: `insert into "_data_pages_local" ("data_page_id", "account_id")
        select ?, ? where changes() = 1`,
        params: [dataPageId, userId],
      },
    ],
  };
}

async function _createPage(
  params: Readonly<{
    request: Readonly<DesktopDraftRequest>;
    options: Parameters<DataPageDraftClientApi["createPage"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["createPage"]> {
  const { request, options } = params;
  const {
    getUserId,
    scope,
    assertRequestAccount,
    pageAccounts,
    dependencies,
    assertTransactionOwner,
  } = request;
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
  const { results } = await dependencies.transaction(
    _makeCreateTransaction({ options, userId, profileId, dataPageId, now }),
  );
  assertRequestAccount(account);
  assertTransactionOwner(results);
  await getUserId(account);
  assertRequestAccount(account);
  pageAccounts.set(dataPageId, userId);
  return dataPageId;
}

async function _saveDraft(
  params: Readonly<{
    request: Readonly<DesktopDraftRequest>;
    options: Readonly<SaveDraftOptions>;
  }>,
): Promise<SaveDraftResult> {
  const { request, options } = params;
  const {
    getUserId,
    scope,
    dependencies,
    assertRequestAccount,
    assertTransactionOwner,
    confirmSaveAccount,
    pageAccounts,
  } = request;
  const userId = await getUserId(scope);
  if (
    options.expectedAccountId !== undefined &&
    options.expectedAccountId !== userId
  ) {
    throw new Error("The editor's account is no longer signed in");
  }
  const account = { accountId: userId, generation: scope.generation };
  const { results } = await dependencies.transaction(
    _makeSaveTransaction({ ...options, accountId: userId }),
  );
  assertRequestAccount(account);
  assertTransactionOwner(results);
  if (results[1]?.changes === 1) {
    const revision = options.expectedRevision + 1;
    const confirmed = await confirmSaveAccount(account);
    assertRequestAccount(account);
    if (!confirmed) {
      return { status: "saved-awaiting-account", revision };
    }
    pageAccounts.set(options.dataPageId, userId);
    return { status: "saved", revision };
  }
  await getUserId(account);
  assertRequestAccount(account);
  return { status: "stale" };
}

function _handoffDraft(
  params: Readonly<{
    dependencies: Readonly<DataPageDraftClientDependencies>;
    pageAccounts: ReadonlyMap<DataPage.Id, string>;
    options: Readonly<SaveDraftOptions>;
  }>,
): boolean {
  const { dependencies, pageAccounts, options } = params;
  const accountId = pageAccounts.get(options.dataPageId);
  if (
    accountId === undefined ||
    (options.expectedAccountId !== undefined &&
      options.expectedAccountId !== accountId)
  ) {
    return false;
  }
  try {
    return dependencies.handoffTransaction(
      _makeSaveTransaction({ ...options, accountId }),
    );
  } catch {
    return false;
  }
}

/** Gives createDesktopDrafts its account-scoped SQLite transactions. */
export const DesktopDraftWrites = {
  /** Creates a page and its first local draft for the desktop editor. */
  createPage: _createPage,
  /** Saves a new revision in the requesting editor's SQLite mirror. */
  saveDraft: _saveDraft,
  /** Hands the closing editor's save to the native transaction queue. */
  handoffDraft: _handoffDraft,
};
