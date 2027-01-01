import { isPlainObject } from "@avandar/utils";
import { DRAFT_CACHE_MAX_AGE_SECONDS } from "$/dataPages/draftCache";
import { OfflineDraftRevisions } from "../OfflineDraftRevisions/OfflineDraftRevisions";
import {
  DRAFT_COLUMNS,
  DRAFT_COLUMNS_WITH_PAGE_TYPE,
} from "./webDraftProjection";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageDraftClientApi } from "./DataPageDraftClient.types";
import type { RequestContext } from "./webDrafts";

function _isFreshDraft(response: Response): boolean {
  const date = response.headers.get("date");
  return !(
    date && Date.parse(date) < Date.now() - DRAFT_CACHE_MAX_AGE_SECONDS * 1000
  );
}

async function _readCachedRow(response: Response): Promise<unknown> {
  const body: unknown = response.ok
    ? await response.json().catch(() => {
        return undefined;
      })
    : undefined;
  return Array.isArray(body) ? body[0] : body;
}

type DraftEntry = {
  id: DataPage.Id;
  preferred: boolean;
  draft: { document: unknown; revision: number } | undefined;
};

type DraftCacheEntry = DraftEntry | { id: DataPage.Id; hasDraft: true };

function _readDraftDocument({
  row,
  minimumRevision,
}: Readonly<{ row: unknown; minimumRevision: number }>): DraftEntry["draft"] {
  return row &&
    typeof row === "object" &&
    "document" in row &&
    row.document != null &&
    "revision" in row &&
    typeof row.revision === "number" &&
    row.revision >= minimumRevision
    ? { document: row.document, revision: row.revision }
    : undefined;
}

async function _readCachedDraft({
  cache,
  key,
  accountId,
}: Readonly<{
  cache: Cache;
  key: Request;
  accountId: string;
}>): Promise<DraftCacheEntry | undefined> {
  const params = new URL(key.url).searchParams;
  if (params.get("__avandar_draft_account") !== accountId) {
    return undefined;
  }
  const id = params.get("data_page_id");
  if (!id?.startsWith("eq.")) {
    return undefined;
  }
  const dataPageId = id.slice(3) as DataPage.Id;
  const select = params.get("select")?.replace(/\s/g, "");
  const base = DRAFT_COLUMNS.replace(/\s/g, "");
  const preferred = select === DRAFT_COLUMNS_WITH_PAGE_TYPE.replace(/\s/g, "");
  const checksExistence = select === "data_page_id";
  if (select !== base && !preferred && !checksExistence) {
    return undefined;
  }
  const response = await cache.match(key);
  if (!response || !_isFreshDraft(response)) {
    return undefined;
  }
  const row = await _readCachedRow(response);
  if (checksExistence) {
    return isPlainObject(row) && row["data_page_id"] === dataPageId
      ? { id: dataPageId, hasDraft: true }
      : undefined;
  }
  const minimumRevision = await OfflineDraftRevisions.get({
    accountId,
    dataPageId,
  });
  const draft = _readDraftDocument({ row, minimumRevision });
  return { id: dataPageId, preferred, draft };
}

function _selectLocalDrafts(
  entries: ReadonlyArray<DraftCacheEntry | undefined>,
): Map<DataPage.Id, unknown> {
  // A copy can cache a document without the editor's draft existence check.
  const existingDraftIds = new Set(
    entries.flatMap((entry) => {
      return entry && "hasDraft" in entry ? [entry.id] : [];
    }),
  );
  const valid = entries.filter((entry) => {
    return entry !== undefined && "preferred" in entry;
  });
  const unavailable = new Set(
    valid
      .filter((entry) => {
        return entry.preferred && !entry.draft;
      })
      .map((entry) => {
        return entry.id;
      }),
  );
  const drafts = valid
    .filter((entry) => {
      return (
        entry.draft &&
        existingDraftIds.has(entry.id) &&
        !unavailable.has(entry.id)
      );
    })
    .sort((a, b) => {
      return a.draft!.revision - b.draft!.revision;
    });
  return new Map(
    drafts.map(({ id, draft }) => {
      return [id, draft!.document];
    }),
  );
}

/** Reads the available draft documents for the pinned web account. */
export async function getLocalWebDrafts({
  context,
}: {
  context: Readonly<RequestContext>;
}): ReturnType<DataPageDraftClientApi["getLocalDrafts"]> {
  try {
    if (
      typeof caches === "undefined" ||
      !(await caches.has("supabase-drafts"))
    ) {
      return new Map();
    }
    const request = await context.getRequest();
    const cache = await caches.open("supabase-drafts");
    const entries = await Promise.all(
      (await cache.keys()).map(async (key) => {
        return _readCachedDraft({ cache, key, accountId: request.accountId });
      }),
    );
    context.assertRequestAccount(request);
    return _selectLocalDrafts(entries);
  } catch {
    return new Map();
  }
}
