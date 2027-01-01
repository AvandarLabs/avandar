import { DRAFT_CACHE_MAX_AGE_SECONDS } from "$/dataPages/draftCache";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isDataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import { OfflineDraftRevisions } from "../OfflineDraftRevisions/OfflineDraftRevisions";
import { DraftAppearedError } from "./DraftAppearedError";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type { Json } from "$/types/database.types";
import type {
  DataPageDraftClientApi,
  DataPageDraftSummary,
  SaveDraftOptions,
} from "./DataPageDraftClient.types";
import type { PageRequest, RequestContext } from "./webDrafts";

const SUMMARY_PAGE_SIZE = 1_000;
const DRAFT_COLUMNS =
  "data_page_id, document, revision, updated_at, updated_by";

const DRAFT_COLUMNS_WITH_PAGE_TYPE =
  `${DRAFT_COLUMNS}, data_pages(page_type)` as const;

function _getPreferredDraftUrl(apiUrl: string, dataPageId: DataPage.Id): string {
  const base = apiUrl.endsWith("/") ? apiUrl : `${apiUrl}/`;
  const url = new URL("rest/v1/data_pages__drafts", base);
  url.searchParams.set(
    "select",
    DRAFT_COLUMNS_WITH_PAGE_TYPE.replace(/\s/g, ""),
  );
  url.searchParams.set("data_page_id", `eq.${dataPageId}`);
  return url.href;
}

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
  const { dataPageId, includePageType, expectedAccountId, verifyCurrent } = options;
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
  if (verifyCurrent) {
    if (data !== null && data.data_page_id !== dataPageId) {
      throw new Error("Draft changed before it could be copied");
    }
    // Draft GETs can fall back to a cached document. HEAD reaches the server.
    const liveDraft = request.db
      .from("data_pages__drafts")
      .select("data_page_id", { head: true, count: "exact" })
      .eq("data_page_id", dataPageId);
    const { count } = await (
      data === null ? liveDraft : liveDraft.eq("revision", data.revision)
    )
      .setHeader("Authorization", `Bearer ${request.accessToken}`)
      .retry(false)
      .throwOnError();
    assertRequestAccount(request);
    if (data === null && count === 1) {
      throw new DraftAppearedError();
    }
    if (count !== (data === null ? 0 : 1)) {
      throw new Error("Draft changed before it could be copied");
    }
  }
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

async function _getLocalDrafts({ context }: { context: Readonly<RequestContext> }): ReturnType<DataPageDraftClientApi["getLocalDrafts"]> {
  try {
    if (typeof caches === "undefined" || !(await caches.has("supabase-drafts"))) { return new Map(); }
    const request = await context.getRequest();
    const cache = await caches.open("supabase-drafts");
    const entries = await Promise.all((await cache.keys()).map(async (key) => {
      const params = new URL(key.url).searchParams;
      if (params.get("__avandar_draft_account") !== request.accountId) { return undefined; }
      const id = params.get("data_page_id");
      if (!id?.startsWith("eq.")) { return undefined; }
      const dataPageId = id.slice(3) as DataPage.Id;
      const select = params.get("select")?.replace(/\s/g, "");
      const base = DRAFT_COLUMNS.replace(/\s/g, "");
      const preferred = select === DRAFT_COLUMNS_WITH_PAGE_TYPE.replace(/\s/g, "");
      if (select !== base && !preferred) { return undefined; }
      const response = await cache.match(key);
      if (!response) { return undefined; }
      const date = response.headers.get("date");
      if (date && Date.parse(date) < Date.now() - DRAFT_CACHE_MAX_AGE_SECONDS * 1000) { return undefined; }
      const body: unknown = response.ok ? await response.json().catch(() => undefined) : undefined;
      const row: unknown = Array.isArray(body) ? body[0] : body;
      const minimumRevision = await OfflineDraftRevisions.get({
        accountId: request.accountId,
        dataPageId,
      });
      const draft =
        row &&
        typeof row === "object" &&
        "document" in row &&
        row.document != null &&
        "revision" in row &&
        typeof row.revision === "number" &&
        row.revision >= minimumRevision
          ? { document: row.document, revision: row.revision }
          : undefined;
      return { id: dataPageId, preferred, draft };
    }));
    context.assertRequestAccount(request);
    const valid = entries.filter((entry) => entry !== undefined);
    const unavailable = new Set(valid.filter((entry) => entry.preferred && !entry.draft).map((entry) => entry.id));
    const drafts = valid.filter((entry) => entry.draft && !unavailable.has(entry.id)).sort((a, b) => a.draft!.revision - b.draft!.revision);
    return new Map(drafts.map(({ id, draft }) => [id, draft!.document]));
  } catch {
    return new Map();
  }
}

/** Gives createWebDrafts the reads and writes for its pinned web account. */
export const WebDraftOperations = {
  /** Gives the closing GET the same address as getDraft with the page type. */
  getPreferredDraftUrl: _getPreferredDraftUrl,
  /** Builds the named save RPC arguments for normal and closing writes. */
  getSaveArguments: _getSaveArguments,
  /** Reads a stored draft without altering its JSON. */
  getDraft: _getDraft,
  /** Checks the draft row without requesting its contents. */
  hasDraft: _hasDraft,
  /** Reads cached documents for the pinned account. */
  getLocalDrafts: _getLocalDrafts,
  /** Reads every summary page for the pinned account. */
  getDraftSummaries: _getDraftSummaries,
  /** Saves the next revision with the pinned access token. */
  saveDraft: _saveDraft,
  /** Creates the page and its first draft atomically. */
  createPage: _createPage,
  /** Copies a draft through the authenticated web RPC. */
  createPageCopy: _createPageCopy,
};
