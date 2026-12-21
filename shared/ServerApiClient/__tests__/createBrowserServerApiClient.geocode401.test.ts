import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserServerApiClient } from "$/ServerApiClient/createBrowserServerApiClient.ts";
import { SessionExpiredError } from "$/ServerApiClient/ServerApiSessionRefresher.ts";

const { invoke, refreshSession } = vi.hoisted(() => {
  return { invoke: vi.fn(), refreshSession: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { functions: { invoke }, auth: { refreshSession } };
      },
    },
  };
});

const PRIVATE_SENTINEL = "synthetic-private-address-and-key";
const GEOCODE_REQUEST = {
  route: "geocode/search",
  method: "POST",
  body: JSON.stringify({ text: "Rue de Rivoli", lang: "fr" }),
} as const;

function _useSdkFetch(fetchImpl: typeof fetch): void {
  const supabase = createClient("https://api.example.test", "test-key", {
    global: { fetch: fetchImpl },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const functions = supabase.functions;
  invoke.mockImplementation(functions.invoke.bind(functions));
}

function _refreshedSession() {
  return {
    data: { session: { access_token: "fresh" }, user: {} },
    error: null,
  };
}

describe("geocode HTTP 401 body disposal", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it.each([
    { route: "geocode/search", shouldCancel: true },
    { route: "fake/route", shouldCancel: false },
  ])(
    "only geocode cancels an initial HTTP 401 body before refresh ($route)",
    async ({ route, shouldCancel }) => {
      const cancel = vi.fn();
      const unauthorizedResponse = new Response(
        new ReadableStream({ cancel }),
        {
          status: 401,
        },
      );
      _useSdkFetch(
        vi
          .fn()
          .mockResolvedValueOnce(unauthorizedResponse)
          .mockResolvedValueOnce(Response.json({ candidates: [] })),
      );
      let wasCancelledAtRefresh = false;
      refreshSession.mockImplementationOnce(() => {
        wasCancelledAtRefresh = unauthorizedResponse.bodyUsed;
        return Promise.resolve(_refreshedSession());
      });

      await expect(
        createBrowserServerApiClient().invokeFunction({
          ...GEOCODE_REQUEST,
          route,
        }),
      ).resolves.toEqual({ candidates: [] });
      expect(wasCancelledAtRefresh).toBe(shouldCancel);
      expect(cancel).toHaveBeenCalledTimes(shouldCancel ? 1 : 0);
    },
  );

  it("cancels both HTTP 401 bodies when a refreshed session also expires", async () => {
    const firstResponse = new Response(PRIVATE_SENTINEL, { status: 401 });
    const cancel = vi.fn().mockRejectedValue(new Error(PRIVATE_SENTINEL));
    const secondResponse = new Response(new ReadableStream({ cancel }), {
      status: 401,
    });
    _useSdkFetch(
      vi
        .fn()
        .mockResolvedValueOnce(firstResponse)
        .mockResolvedValueOnce(secondResponse),
    );
    refreshSession.mockResolvedValueOnce(_refreshedSession());

    await expect(
      createBrowserServerApiClient().invokeFunction(GEOCODE_REQUEST),
    ).rejects.toBeInstanceOf(SessionExpiredError);
    expect(firstResponse.bodyUsed).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});
