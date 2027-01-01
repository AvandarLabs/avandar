import { DRAFT_CACHE_MAX_AGE_SECONDS } from "../../../shared/dataPages/draftCache";
import type { VitePWAOptions } from "vite-plugin-pwa";

type RuntimeCaching = NonNullable<
  NonNullable<VitePWAOptions["workbox"]>["runtimeCaching"]
>[number];

type DraftRuntimeCaching = RuntimeCaching & {
  urlPattern: RegExp;
  options: { plugins: [typeof draftCachePlugin] };
};

type DraftCacheWorker = typeof globalThis & {
  avandarDraftCacheWrites?: Map<string, Promise<void>>;
  caches: {
    match: (
      key: string,
      options: { cacheName: string },
    ) => Promise<Response | undefined>;
  };
};

type DraftCacheState = {
  draftAccountId?: string;
  draftCacheKey?: string;
  draftCachePageId?: string;
  readDraftRevision?: (
    candidate: Response | undefined,
  ) => Promise<number | undefined>;
  releaseDraftCacheWrite?: () => void;
};

// Workbox serializes lifecycle callbacks into the service worker and shares
// the plugin state between callbacks for each request.
const draftCachePlugin = {
  handlerWillStart: async ({
    request,
    state,
  }: {
    request: Request;
    state?: DraftCacheState;
  }) => {
    if (state === undefined) {
      return;
    }
    const params = new URL(request.url).searchParams;
    const columns = params
      .get("select")
      ?.split(",")
      .map((column) => {
        return column.trim();
      });
    const pageFilter = params.get("data_page_id");
    if (pageFilter?.startsWith("eq.") && columns?.join() === "data_page_id") {
      state.draftCachePageId = pageFilter.slice(3);
    }
    if (
      !pageFilter?.startsWith("eq.") ||
      !columns?.includes("document") ||
      !columns.includes("revision")
    ) {
      return;
    }
    state.draftCachePageId = pageFilter.slice(3);
    state.readDraftRevision = async (candidate) => {
      if (!candidate?.ok) {
        return undefined;
      }
      const body: unknown = await candidate.json().catch(() => {
        return undefined;
      });
      const row: unknown = Array.isArray(body) ? body[0] : body;
      return row !== null &&
        typeof row === "object" &&
        "revision" in row &&
        typeof row.revision === "number"
        ? row.revision
        : undefined;
    };
  },
  cacheKeyWillBeUsed: async ({
    request,
    state,
  }: {
    request: Request;
    state?: DraftCacheState;
  }): Promise<string> => {
    let accountId: string | undefined;
    try {
      const token = request.headers
        .get("authorization")
        ?.match(/^Bearer (\S+)$/i)?.[1];
      const payload = token?.split(".")[1];
      if (payload !== undefined) {
        const claims: unknown = JSON.parse(
          atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
        );
        if (
          claims !== null &&
          typeof claims === "object" &&
          "sub" in claims &&
          typeof claims.sub === "string" &&
          claims.sub.length > 0
        ) {
          accountId = claims.sub;
        }
      }
    } catch {
      // Unidentifiable sessions never read or write a cached draft.
    }
    const key = new URL(request.url);
    key.searchParams.set("__avandar_draft_account", accountId ?? "");
    if (state !== undefined) {
      state.draftAccountId = accountId;
      state.draftCacheKey = key.href;
    }
    return key.href;
  },
  cacheWillUpdate: async ({
    response,
    state,
  }: {
    response: Response;
    state?: DraftCacheState;
  }): Promise<Response | null> => {
    if (
      typeof state?.draftAccountId !== "string" ||
      ![200, 401, 403, 404].includes(response.status)
    ) {
      return null;
    }
    const { draftCacheKey: key, readDraftRevision } = state;
    if (key === undefined || readDraftRevision === undefined) {
      return response;
    }
    // Workbox awaits this hook before putting the response. Each full draft
    // waits for the preceding write to finish, including writes from other
    // tabs.
    const worker = globalThis as DraftCacheWorker;
    const writes = (worker.avandarDraftCacheWrites ??= new Map());
    const previous = writes.get(key);
    let release: (() => void) | undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    writes.set(key, current);
    state.releaseDraftCacheWrite = () => {
      if (writes.get(key) === current) {
        writes.delete(key);
      }
      release?.();
    };
    await previous;
    const nextRevision = await readDraftRevision(response.clone());
    if (nextRevision === undefined) {
      // Empty results and denials still replace older readable responses.
      return response;
    }
    const stored = await worker.caches.match(key, {
      cacheName: "supabase-drafts",
    });
    const storedRevision = await readDraftRevision(stored);
    return storedRevision !== undefined && nextRevision < storedRevision
      ? null
      : response;
  },
  cacheDidUpdate: async ({ state }: { state?: DraftCacheState }) => {
    const accountId = state?.draftAccountId;
    const dataPageId = state?.draftCachePageId;
    if (typeof accountId !== "string" || typeof dataPageId !== "string") {
      return;
    }
    try {
      const channel = new BroadcastChannel("avandar:data-page-offline-copy");
      try {
        channel.postMessage({ accountId, dataPageId });
      } finally {
        channel.close();
      }
    } catch {
      // CacheStorage is available for a later scan even without notification.
    }
  },
  handlerDidComplete: async ({ state }: { state?: DraftCacheState }) => {
    state?.releaseDraftCacheWrite?.();
  },
  cachedResponseWillBeUsed: async ({
    cachedResponse,
    state,
  }: {
    cachedResponse?: Response;
    state?: DraftCacheState;
  }): Promise<Response | undefined> => {
    return typeof state?.draftAccountId === "string"
      ? cachedResponse
      : undefined;
  },
};

/** Gives draft GETs an account-owned offline copy in the service worker. */
export function makeDraftRuntimeCachingFromSupabaseApiUrl(
  supabaseApiUrl: string,
): DraftRuntimeCaching {
  const escapedOrigin = supabaseApiUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return {
    urlPattern: new RegExp(
      `^${escapedOrigin}/rest/v1/data_pages__drafts(?:\\?|$)`,
    ),
    handler: "NetworkFirst",
    options: {
      cacheName: "supabase-drafts",
      expiration: {
        maxEntries: 100,
        maxAgeSeconds: DRAFT_CACHE_MAX_AGE_SECONDS,
      },
      plugins: [draftCachePlugin],
    },
  };
}
