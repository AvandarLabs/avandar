import { createWebLogger } from "@avandar/logger";
import { createSupabaseCrudFunctions } from "@clients/SupabaseCrudClient/createSupabaseCrudFunctions.ts";
import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RegisteredSupabaseDatabase } from "@clients/Register.types.ts";
import type { AnySupabaseCrudModelSpec } from "@clients/SupabaseCrudClient/SupabaseCrudClient.types.ts";

/** Reads one row by ID through a real client whose server is `fetchStub`. */
function _getRowById(fetchStub: typeof fetch): Promise<unknown> {
  const dbClient = createClient<RegisteredSupabaseDatabase>(
    "http://localhost:54321",
    "test-anon-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetchStub },
    },
  );
  const crudFunctions = createSupabaseCrudFunctions<AnySupabaseCrudModelSpec>({
    tableName: "datasets" as never,
    dbTablePrimaryKey: "id" as never,
    dbClient,
  });
  return crudFunctions.getById({
    id: "row-1" as never,
    logger: createWebLogger({ enabled: false }),
  });
}

function _respondWith({
  status,
  body,
}: Readonly<{ status: number; body: unknown }>): typeof fetch {
  return async () => {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("supabaseGetById through a real PostgREST client", () => {
  it.each([
    ["a 403 with no code", 403, { message: "Forbidden" }],
    ["a 401 with no code", 401, { message: "Invalid API key" }],
    [
      "a 401 whose code alone would read as a 403",
      401,
      { message: "permission denied", code: "42501" },
    ],
    ["a 403 with no body", 403, null],
    ["a 500", 500, { message: "Server error" }],
  ] as const)(
    "keeps the HTTP status of %s on the error it throws",
    async (_label, status, body) => {
      const thrown = await _getRowById(_respondWith({ status, body })).catch(
        (error: unknown) => {
          return error;
        },
      );

      expect(thrown).toMatchObject({ status });
    },
  );

  it("answers with the row the server returned", async () => {
    const row = { id: "row-1" };
    expect(
      await _getRowById(_respondWith({ status: 200, body: [row] })),
    ).toEqual(row);
  });

  it("answers undefined when no row has the ID", async () => {
    expect(
      await _getRowById(_respondWith({ status: 200, body: [] })),
    ).toBeUndefined();
  });

  it("throws a dropped connection as the fetch failure it was", async () => {
    vi.useFakeTimers();
    const pending = _getRowById(async () => {
      throw new TypeError("Failed to fetch");
    }).catch((error: unknown) => {
      return error;
    });
    await vi.runAllTimersAsync();

    expect(await pending).toBeInstanceOf(TypeError);
  });
});
