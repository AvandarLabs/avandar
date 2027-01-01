import { DRAFT_CACHE_MAX_AGE_SECONDS } from "../../../shared/dataPages/draftCache.ts";
import type { VitePWAOptions } from "vite-plugin-pwa";

type RuntimeCaching = NonNullable<
  NonNullable<VitePWAOptions["workbox"]>["runtimeCaching"]
>[number];

type DraftRuntimeCaching = RuntimeCaching & {
  urlPattern: RegExp;
  options: { plugins: [typeof draftCachePlugin] };
};

// Workbox serializes these callbacks into the service worker. Each callback
// must be self-contained.
const draftCachePlugin = {
  cacheKeyWillBeUsed: async ({
    request,
    state,
  }: {
    request: Request;
    state?: Record<string, unknown>;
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
    state?: Record<string, unknown>;
  }): Promise<Response | null> => {
    if (
      typeof state?.draftAccountId !== "string" ||
      ![200, 401, 403, 404].includes(response.status)
    ) {
      return null;
    }
    const key = state.draftCacheKey;
    if (typeof key !== "string") {
      return response;
    }
    const params = new URL(key).searchParams;
    const columns = params.get("select")?.split(",").map((column) => {
      return column.trim();
    });
    const pageFilter = params.get("data_page_id");
    if (
      !pageFilter?.startsWith("eq.") ||
      !columns?.includes("document") ||
      !columns.includes("revision")
    ) {
      return response;
    }
    state.draftCachePageId = pageFilter.slice(3);

    // Workbox awaits this test before putting the response. Each full draft
    // waits for the preceding write to finish, including writes from other tabs.
    const worker = globalThis as typeof globalThis & {
      avandarDraftCacheWrites?: Map<string, Promise<void>>;
      caches: {
        match: (key: string, options: { cacheName: string }) => Promise<Response | undefined>;
      };
    };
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

    const getRevision = async (candidate: Response | undefined) => {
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
    const nextRevision = await getRevision(response.clone());
    if (nextRevision === undefined) {
      // Empty results and denials still replace older readable responses.
      return response;
    }
    const stored = await worker.caches.match(key, {
      cacheName: "supabase-drafts",
    });
    const storedRevision = await getRevision(stored);
    return storedRevision !== undefined && nextRevision < storedRevision
      ? null
      : response;
  },
  cacheDidUpdate: async ({ state }: { state?: Record<string, unknown> }) => {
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
  handlerDidComplete: async ({ state }: { state?: Record<string, unknown> }) => {
    const release = state?.releaseDraftCacheWrite;
    if (typeof release === "function") {
      release();
    }
  },
  cachedResponseWillBeUsed: async ({
    cachedResponse,
    state,
  }: {
    cachedResponse?: Response;
    state?: Record<string, unknown>;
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
      expiration: { maxEntries: 100, maxAgeSeconds: DRAFT_CACHE_MAX_AGE_SECONDS },
      plugins: [draftCachePlugin],
    },
  };
}
