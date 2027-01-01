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
    if (state !== undefined) {
      state.draftAccountId = accountId;
    }
    const key = new URL(request.url);
    key.searchParams.set("__avandar_draft_account", accountId ?? "");
    return key.href;
  },
  cacheWillUpdate: async ({
    response,
    state,
  }: {
    response: Response;
    state?: Record<string, unknown>;
  }): Promise<Response | null> => {
    // A live denial replaces an old readable response so going offline
    // afterwards does not resurrect access that was refused online.
    return typeof state?.draftAccountId === "string" &&
      [200, 401, 403, 404].includes(response.status)
      ? response
      : null;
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
