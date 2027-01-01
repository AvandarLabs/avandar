import { vi } from "vitest";
import type { DraftFixtureState } from "./savedDraftFixtureState";

type DraftFetchOptions = {
  state: DraftFixtureState;
  copyId: string;
  authorId: string;
};

type ReadDraftOptions = DraftFetchOptions & {
  url: URL;
  account: string;
  getRevision: () => number;
};

function _makeCachedDraftReader({
  cache,
  key,
}: Readonly<{ cache: Map<string, string>; key: string }>): () => Response {
  return () => {
    const stored = cache.get(key);
    if (stored === undefined) {
      throw new TypeError("Offline without a cached draft");
    }
    return new Response(stored, {
      headers: { "content-type": "application/json" },
    });
  };
}

function _buildDraftResponse({
  options,
  dataPageId,
  existenceOnly,
  includesPageType,
}: Readonly<{
  options: Readonly<ReadDraftOptions>;
  dataPageId: string | undefined;
  existenceOnly: boolean;
  includesPageType: boolean | undefined;
}>): string {
  const { state, authorId, getRevision } = options;
  return JSON.stringify(
    state.hasDraft
      ? existenceOnly
        ? { data_page_id: dataPageId }
        : {
            data_page_id: dataPageId,
            document: state.documentJson,
            revision: getRevision(),
            updated_at: "2026-12-30T00:00:00Z",
            updated_by:
              state.saveResult === "stale" ? "another-account" : authorId,
            ...(includesPageType
              ? { data_pages: { page_type: "dashboard" } }
              : {}),
          }
      : null,
  );
}

async function _readDraft(
  options: Readonly<ReadDraftOptions>,
): Promise<Response> {
  const { url, account, state, copyId } = options;
  const key = `${account}:${url.href}`;
  const readCachedDraft = _makeCachedDraftReader({ cache: state.cache, key });
  if (state.offline) {
    return readCachedDraft();
  }
  const dataPageId = url.searchParams
    .get("data_page_id")
    ?.replace(/^eq\./u, "");
  const select = url.searchParams.get("select");
  const existenceOnly = select === "data_page_id";
  const includesPageType = select?.includes("data_pages(page_type)");
  if (dataPageId === copyId && !existenceOnly) {
    await state.copyDraftRead;
  }
  const body = _buildDraftResponse({
    options,
    dataPageId,
    existenceOnly,
    includesPageType,
  });
  if (includesPageType) {
    try {
      await state.beforePreferredRead?.();
    } catch {
      return readCachedDraft();
    }
  }
  state.cache.set(key, body);
  return new Response(body, {
    headers: { "content-type": "application/json" },
  });
}

function _writeDraft(
  options: Readonly<{
    url: URL;
    state: DraftFixtureState;
    copyId: string;
    revision: number;
  }>,
): Response {
  const { url, state, copyId, revision } = options;
  if (url.pathname.endsWith("rpc_data_pages__create_copy")) {
    return new Response(JSON.stringify(copyId), {
      headers: { "content-type": "application/json" },
    });
  }
  return state.saveResult === "stale"
    ? new Response(
        JSON.stringify({
          code: "P0001",
          hint: "stale_draft",
          message: "conflict",
        }),
        { status: 400, headers: { "content-type": "application/json" } },
      )
    : new Response(String(revision), {
        headers: { "content-type": "application/json" },
      });
}

/**
 * Captures draft GETs and saves for the integration editor's Supabase client.
 */
export function createSavedDraftFetch(
  options: Readonly<DraftFetchOptions>,
): typeof fetch {
  const { state, copyId, authorId } = options;
  let revision = 1;
  const getRevision = () => {
    return revision;
  };
  const fetchDraft = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const account = new Headers(init?.headers).get("authorization") ?? "";
      state.requests.push({ url, method, account, keepalive: init?.keepalive });
      if (method !== "GET") {
        if (!url.pathname.endsWith("rpc_data_pages__create_copy")) {
          revision += 1;
          if (state.saveResult === "saved" && typeof init?.body === "string") {
            const save: unknown = JSON.parse(init.body);
            if (save && typeof save === "object" && "p_document" in save) {
              state.documentJson = save.p_document;
            }
          }
        }
        return _writeDraft({ url, state, copyId, revision });
      }
      return _readDraft({ url, account, state, copyId, authorId, getRevision });
    },
  );
  return fetchDraft;
}
