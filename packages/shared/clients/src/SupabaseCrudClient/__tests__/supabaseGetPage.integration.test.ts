import { createWebLogger } from "@avandar/logger";
import { awaitSupabaseReadResponse } from "@clients/SupabaseCrudClient/awaitSupabaseReadResponse.ts";
import { createSupabaseCrudFunctions } from "@clients/SupabaseCrudClient/createSupabaseCrudFunctions.ts";
import { PostgrestError } from "@supabase/postgrest-js";
import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RegisteredSupabaseDatabase } from "@clients/Register.types.ts";
import type { AnySupabaseCrudModelSpec } from "@clients/SupabaseCrudClient/SupabaseCrudClient.types.ts";

const NOOP_LOGGER = createWebLogger({ enabled: false });

function _createPageCaller(fetchStub: typeof fetch) {
  const dbClient = createClient<RegisteredSupabaseDatabase>(
    "http://localhost:54321",
    "test-anon-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetchStub },
    },
  );
  return createSupabaseCrudFunctions<AnySupabaseCrudModelSpec>({
    tableName: "datasets__geocoding_bindings" as never,
    dbTablePrimaryKey: "id" as never,
    dbClient,
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("supabaseGetPage real PostgrestClient integration", () => {
  it.each([
    [
      "HTTP 401 JSON without code",
      401,
      JSON.stringify({ message: "Unauthorized" }),
      "application/json",
    ],
    [
      "HTTP 403 JSON without code",
      403,
      JSON.stringify({ message: "Forbidden" }),
      "application/json",
    ],
    ["HTTP 401 JSON null body", 401, "null", "application/json"],
    ["HTTP 403 JSON null body", 403, "null", "application/json"],
    ["HTTP 401 empty body", 401, "", "text/plain"],
    [
      "HTTP 500 JSON",
      500,
      JSON.stringify({ message: "Server error" }),
      "application/json",
    ],
  ] as const)(
    "preserves numeric status on PostgrestError for %s",
    async (_label, status, body, contentType) => {
      const fns = _createPageCaller(async () => {
        return new Response(body, {
          status,
          headers: { "content-type": contentType },
        });
      });
      const thrown = await fns
        .getPage({ pageNum: 0, pageSize: 1, logger: NOOP_LOGGER })
        .catch((error: unknown) => {
          return error;
        });

      expect(thrown).toBeInstanceOf(PostgrestError);
      expect((thrown as { status?: number }).status).toBe(status);
    },
  );

  it("reconstructs TypeError fetch rejection instead of PostgrestError status 0", async () => {
    vi.useFakeTimers();
    const fns = _createPageCaller(async () => {
      throw new TypeError("Failed to fetch");
    });
    const pending = fns
      .getPage({ pageNum: 0, pageSize: 1, logger: NOOP_LOGGER })
      .catch((error: unknown) => {
        return error;
      });
    await vi.runAllTimersAsync();
    const thrown = await pending;

    expect(thrown).toBeInstanceOf(TypeError);
    expect(thrown).not.toBeInstanceOf(PostgrestError);
    expect((thrown as Error).message).toBe("Failed to fetch");
  });

  it.each([
    ["AbortError", new DOMException("Aborted", "AbortError")],
    ["TimeoutError", new DOMException("Timed out", "TimeoutError")],
  ] as const)(
    "reconstructs DOMException %s from status 0 fetch rejection",
    async (expectedName, fetchError) => {
      vi.useFakeTimers();
      const fns = _createPageCaller(async () => {
        throw fetchError;
      });
      const pending = fns
        .getPage({ pageNum: 0, pageSize: 1, logger: NOOP_LOGGER })
        .catch((error: unknown) => {
          return error;
        });
      await vi.runAllTimersAsync();
      const thrown = await pending;

      expect(thrown).toBeInstanceOf(DOMException);
      expect(thrown).not.toBeInstanceOf(PostgrestError);
      expect((thrown as DOMException).name).toBe(expectedName);
    },
  );

  it("reconstructs TypeError with ECONNREFUSED cause from status 0 fetch rejection", async () => {
    vi.useFakeTimers();
    const cause = Object.assign(new Error("connect ECONNREFUSED"), {
      code: "ECONNREFUSED",
    });
    const fns = _createPageCaller(async () => {
      throw new TypeError("fetch failed", { cause });
    });
    const pending = fns
      .getPage({ pageNum: 0, pageSize: 1, logger: NOOP_LOGGER })
      .catch((error: unknown) => {
        return error;
      });
    await vi.runAllTimersAsync();
    const thrown = await pending;

    expect(thrown).toBeInstanceOf(TypeError);
    expect(thrown).not.toBeInstanceOf(PostgrestError);
    expect((thrown as { cause?: { code?: string } }).cause?.code).toBe(
      "ECONNREFUSED",
    );
  });

  it("reconstructs ERR_NETWORK error from HttpClientError network message", async () => {
    vi.useFakeTimers();
    const networkError = Object.assign(
      new Error("HTTP GET request failed before a response arrived."),
      { name: "HttpClientError" },
    );
    const fns = _createPageCaller(async () => {
      throw networkError;
    });
    const pending = fns
      .getPage({ pageNum: 0, pageSize: 1, logger: NOOP_LOGGER })
      .catch((error: unknown) => {
        return error;
      });
    await vi.runAllTimersAsync();
    const thrown = await pending;

    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).not.toBeInstanceOf(PostgrestError);
    expect((thrown as { code?: string }).code).toBe("ERR_NETWORK");
  });

  it("keeps compatibility with legacy non-thenable query doubles implementing throwOnError", async () => {
    const rows = await awaitSupabaseReadResponse<
      ReadonlyArray<Readonly<{ id: string }>>
    >({
      throwOnError: async () => {
        return { data: [{ id: "row-1" }] };
      },
    });
    expect(rows).toEqual([{ id: "row-1" }]);
  });
});
