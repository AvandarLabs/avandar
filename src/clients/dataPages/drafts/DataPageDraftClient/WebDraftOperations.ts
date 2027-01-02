import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isDataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type { Json } from "$/types/database.types";
import type {
  DataPageDraftClientApi,
  DataPageDraftClientDependencies,
  DataPageDraftSummary,
  LivePreviewRowReader,
  SaveDraftOptions,
} from "./DataPageDraftClient.types";
import type { PageRequest, RequestContext } from "./webDrafts";

const SUMMARY_PAGE_SIZE = 1_000;
const DRAFT_COLUMNS =
  "data_page_id, document, revision, updated_at, updated_by";

const DRAFT_COLUMNS_WITH_PAGE_TYPE =
  `${DRAFT_COLUMNS}, data_pages(page_type)` as const;

function _getSaveArguments(options: Readonly<SaveDraftOptions>): {
  p_data_page_id: DataPage.Id;
  p_expected_revision: number;
  p_document: Json;
  p_page_type?: DataPageType;
} {
  return {
    p_data_page_id: options.dataPageId,
    p_expected_revision: options.expectedRevision,
    p_document: DataPageDocument.toJson(options.document),
    ...(options.pageType === undefined
      ? {}
      : { p_page_type: options.pageType }),
  };
}

function _readProjectedPageType(row: object): unknown {
  if (!("data_pages" in row)) {
    return undefined;
  }
  const relation = row.data_pages;
  return relation && typeof relation === "object" && "page_type" in relation
    ? relation.page_type
    : undefined;
}

function _assertDraftAccount({
  expectedAccountId,
  request,
}: {
  expectedAccountId: User.Id | undefined;
  request: PageRequest;
}): void {
  if (
    expectedAccountId !== undefined &&
    expectedAccountId !== request.accountId
  ) {
    throw new Error("The editor's account is no longer signed in");
  }
}

async function _getDraft(
  params: Readonly<{
    context: Readonly<RequestContext>;
    options: Parameters<DataPageDraftClientApi["getDraft"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["getDraft"]> {
  const { context, options } = params;
  const { getRequest, assertRequestAccount, rememberPageAccount } = context;
  const { dataPageId, includePageType, expectedAccountId } = options;
  const request = await getRequest();
  _assertDraftAccount({ expectedAccountId, request });
  assertRequestAccount(request);
  const drafts = request.db.from("data_pages__drafts");
  const projection = includePageType
    ? drafts.select(DRAFT_COLUMNS_WITH_PAGE_TYPE)
    : drafts.select(DRAFT_COLUMNS);
  const query = projection
    .eq("data_page_id", dataPageId)
    .maybeSingle()
    .setHeader("Authorization", `Bearer ${request.accessToken}`);
  // Workbox already waits for the network. Let a cache miss reach the editor
  // promptly, where it can use the earlier account-scoped projection offline.
  if (includePageType) {
    query.retry(false);
  }
  const { data } = await query.throwOnError();
  assertRequestAccount(request);
  if (data === null) {
    return undefined;
  }
  rememberPageAccount({
    dataPageId: data.data_page_id as DataPage.Id,
    request,
  });
  const pageType = _readProjectedPageType(data);
  return {
    dataPageId: data.data_page_id as DataPage.Id,
    document: data.document,
    revision: data.revision,
    updatedAt: data.updated_at,
    updatedBy: (data.updated_by ?? undefined) as User.Id | undefined,
    ...(includePageType && isDataPageType(pageType) ? { pageType } : {}),
  };
}

async function _hasDraft(
  params: Readonly<{
    context: Readonly<RequestContext>;
    options: Parameters<DataPageDraftClientApi["hasDraft"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["hasDraft"]> {
  const { context, options } = params;
  const { getRequest, assertRequestAccount } = context;
  const { dataPageId } = options;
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
}

async function _hasLivePreviewRow(
  params: Readonly<{
    context: Readonly<RequestContext>;
    dependencies: Readonly<
      Pick<DataPageDraftClientDependencies, "getApiUrl" | "getApiKey" | "fetch">
    >;
    options: Parameters<LivePreviewRowReader>[0];
  }>,
): Promise<boolean> {
  const { context, dependencies, options } = params;
  const request = await context.getRequest();
  _assertDraftAccount({
    expectedAccountId: options.expectedAccountId,
    request,
  });
  context.assertRequestAccount(request);

  const isDraft = options.target === "draft";
  const table = isDraft ? "data_pages__drafts" : "data_pages";
  const idColumn = isDraft ? "data_page_id" : "id";
  const url = new URL(`${dependencies.getApiUrl()}/rest/v1/${table}`);
  url.searchParams.set("select", idColumn);
  url.searchParams.set(idColumn, `eq.${options.dataPageId}`);
  if (options.target === "draft" && options.version) {
    url.searchParams.set("revision", `eq.${options.version.revision}`);
    url.searchParams.set("updated_at", `eq.${options.version.updatedAt}`);
  }

  // The offline worker caches REST GETs. A HEAD with an exact count proves
  // the same RLS selection without letting that cache answer the check.
  const response = await dependencies.fetch(url, {
    method: "HEAD",
    cache: "no-store",
    signal: options.signal,
    headers: {
      apikey: dependencies.getApiKey(),
      authorization: `Bearer ${request.accessToken}`,
      prefer: "count=exact",
    },
  });
  context.assertRequestAccount(request);
  const count = response.headers.get("content-range")?.split("/").at(-1);
  if (!response.ok || (count !== "0" && count !== "1")) {
    throw new Error(`Could not verify preview access (${response.status})`);
  }
  return count === "1";
}

function _readSummaryPage(
  options: Readonly<{
    request: Readonly<PageRequest>;
    workspaceId: Parameters<
      DataPageDraftClientApi["getDraftSummaries"]
    >[0]["workspaceId"];
    lastId: string | undefined;
  }>,
) {
  const { request, workspaceId, lastId } = options;
  const query = request.db
    .from("data_pages__drafts")
    .select(
      "data_page_id, revision, updated_at, title:document->header->>title, data_pages!inner(workspace_id)",
    )
    .eq("data_pages.workspace_id", workspaceId)
    .order("data_page_id", { ascending: true });
  const page = lastId === undefined ? query : query.gt("data_page_id", lastId);
  return page
    .limit(SUMMARY_PAGE_SIZE)
    .setHeader("Authorization", `Bearer ${request.accessToken}`)
    .throwOnError();
}

async function _getDraftSummaries(
  params: Readonly<{
    context: Readonly<RequestContext>;
    options: Parameters<DataPageDraftClientApi["getDraftSummaries"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["getDraftSummaries"]> {
  const { context, options } = params;
  const { getRequest, assertRequestAccount } = context;
  const { workspaceId } = options;
  const request = await getRequest();
  const summaries: DataPageDraftSummary[] = [];
  let lastId: string | undefined;
  while (true) {
    assertRequestAccount(request);
    const { data } = await _readSummaryPage({ request, workspaceId, lastId });
    assertRequestAccount(request);
    const nextId = data.at(-1)?.data_page_id;
    if (nextId !== undefined && lastId !== undefined && nextId <= lastId) {
      throw new Error("The draft summary pagination cursor did not advance");
    }
    summaries.push(
      ...data.map((row) => {
        return {
          dataPageId: row.data_page_id as DataPage.Id,
          title: row.title ?? "",
          revision: row.revision,
          updatedAt: row.updated_at,
        };
      }),
    );
    if (data.length < SUMMARY_PAGE_SIZE) {
      return summaries;
    }
    lastId = nextId;
  }
}

async function _saveDraft(
  params: Readonly<{
    context: Readonly<RequestContext>;
    options: Parameters<DataPageDraftClientApi["saveDraft"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["saveDraft"]> {
  const { context, options } = params;
  const { getRequest, assertRequestAccount, rememberPageAccount } = context;
  const request = await getRequest();
  if (
    options.expectedAccountId !== undefined &&
    options.expectedAccountId !== request.accountId
  ) {
    throw new Error("The editor's account is no longer signed in");
  }
  rememberPageAccount({ dataPageId: options.dataPageId, request });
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
}

async function _createPage(
  params: Readonly<{
    context: Readonly<RequestContext>;
    options: Parameters<DataPageDraftClientApi["createPage"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["createPage"]> {
  const { context, options } = params;
  const { getRequest, assertRequestAccount, rememberPageAccount } = context;
  const request = await getRequest();
  assertRequestAccount(request);
  const { data } = await request.db
    .rpc("rpc_data_pages__create", {
      p_workspace_id: options.workspaceId,
      p_name: options.name,
      p_document: DataPageDocument.toJson(options.document),
      ...(options.pageType === undefined
        ? {}
        : { p_page_type: options.pageType }),
    })
    .setHeader("Authorization", `Bearer ${request.accessToken}`)
    .throwOnError();
  rememberPageAccount({ dataPageId: data as DataPage.Id, request });
  return data as DataPage.Id;
}

async function _createPageCopy(
  params: Readonly<{
    context: Readonly<RequestContext>;
    options: Parameters<DataPageDraftClientApi["createPageCopy"]>[0];
  }>,
): ReturnType<DataPageDraftClientApi["createPageCopy"]> {
  const { context, options } = params;
  const { getRequest, assertRequestAccount, rememberPageAccount } = context;
  const request = await getRequest();
  if (
    options.expectedAccountId !== undefined &&
    options.expectedAccountId !== request.accountId
  ) {
    throw new Error("The editor's account is no longer signed in");
  }
  assertRequestAccount(request);
  const { data } = await request.db
    .rpc("rpc_data_pages__create_copy", {
      p_source_data_page_id: options.sourceDataPageId,
      p_name: options.name,
      p_document:
        options.document === undefined
          ? null
          : DataPageDocument.toJson(options.document),
      ...(options.pageType === undefined
        ? {}
        : { p_page_type: options.pageType }),
    })
    .setHeader("Authorization", `Bearer ${request.accessToken}`)
    .throwOnError();
  rememberPageAccount({ dataPageId: data as DataPage.Id, request });
  return data as DataPage.Id;
}

/** Gives createWebDrafts the reads and writes for its pinned web account. */
export const WebDraftOperations = {
  /** Builds the named save RPC arguments for normal and closing writes. */
  getSaveArguments: _getSaveArguments,
  /** Reads a stored draft without altering its JSON. */
  getDraft: _getDraft,
  /** Checks the draft row without requesting its contents. */
  hasDraft: _hasDraft,
  /** Checks the current preview row without consulting the offline cache. */
  hasLivePreviewRow: _hasLivePreviewRow,
  /** Reads every summary page for the pinned account. */
  getDraftSummaries: _getDraftSummaries,
  /** Saves the next revision with the pinned access token. */
  saveDraft: _saveDraft,
  /** Creates the page and its first draft atomically. */
  createPage: _createPage,
  /** Copies a draft through the authenticated web RPC. */
  createPageCopy: _createPageCopy,
};
