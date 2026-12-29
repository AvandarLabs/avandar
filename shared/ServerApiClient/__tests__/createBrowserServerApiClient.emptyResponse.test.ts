import { FunctionsHttpError } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserServerApiClient } from "$/ServerApiClient/createBrowserServerApiClient.ts";

const { fakeDbClient } = vi.hoisted(() => {
  return {
    fakeDbClient: {
      functions: { invoke: vi.fn() },
      auth: { refreshSession: vi.fn() },
    },
  };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return fakeDbClient;
      },
    },
  };
});

describe("createBrowserServerApiClient empty responses", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it("returns null when a refreshed request receives HTTP 204", async () => {
    fakeDbClient.functions.invoke
      .mockResolvedValueOnce({
        data: null,
        error: new FunctionsHttpError(new Response(null, { status: 401 })),
      })
      .mockResolvedValueOnce({
        data: "",
        error: null,
        response: new Response(null, { status: 204 }),
      });
    fakeDbClient.auth.refreshSession.mockResolvedValueOnce({
      data: { session: { access_token: "fresh" }, user: {} },
      error: null,
    });
    const client = createBrowserServerApiClient();

    await expect(
      client.invokeFunction({ route: "jobs/wake", method: "POST" }),
    ).resolves.toBeNull();
  });

  it("preserves an empty text payload for HTTP 200", async () => {
    fakeDbClient.functions.invoke.mockResolvedValueOnce({
      data: "",
      error: null,
      response: new Response("", { status: 200 }),
    });
    const client = createBrowserServerApiClient();

    await expect(
      client.invokeFunction({ route: "fake/route", method: "GET" }),
    ).resolves.toBe("");
  });
});
