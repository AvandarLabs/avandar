/*
 * Empty-response tests for `createBrowserServerApiClient`: authenticated
 * `jobs/wake` 204 after 401 refresh on the job fetch boundary, plus non-job
 * HTTP 200 empty text preservation.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBrowserServerApiClient } from "$/ServerApiClient/createBrowserServerApiClient.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { ServerApiSessionRefresher } from "$/ServerApiClient/ServerApiSessionRefresher.ts";

const USER_A_ID = "11111111-1111-4111-8111-111111111111";

const { fakeDbClient } = vi.hoisted(() => {
  return {
    fakeDbClient: {
      functions: { invoke: vi.fn() },
      auth: { getSession: vi.fn(), refreshSession: vi.fn() },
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

vi.mock("$/env/getSupabaseApiUrl.ts", () => {
  return {
    getSupabaseApiUrl: () => {
      return "https://api.example.test";
    },
  };
});

vi.mock("$/env/getSupabaseApiKey.ts", () => {
  return {
    getSupabaseApiKey: () => {
      return "test-anon-key";
    },
  };
});

function _makeSession(accessToken: string) {
  return {
    access_token: accessToken,
    refresh_token: "test-refresh",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: USER_A_ID },
  };
}

describe("createBrowserServerApiClient empty responses", () => {
  beforeEach(() => {
    JobSession.__resetForTests();
    ServerApiSessionRefresher.setOnExpired(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
    JobSession.__resetForTests();
    ServerApiSessionRefresher.setOnExpired(undefined);
  });

  it("returns null when a refreshed jobs/wake request receives HTTP 204", async () => {
    let currentSession = _makeSession("test-old");
    fakeDbClient.auth.getSession.mockImplementation(async () => {
      return { data: { session: currentSession }, error: null };
    });
    fakeDbClient.auth.refreshSession.mockImplementationOnce(async () => {
      currentSession = _makeSession("test-fresh");
      return {
        data: { session: currentSession, user: currentSession.user },
        error: null,
      };
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const client = createBrowserServerApiClient();

    await expect(
      client.invokeFunction({ route: "jobs/wake", method: "POST" }),
    ).resolves.toBeNull();
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(
      fetchSpy.mock.calls.map((call) => {
        return new Headers(call[1]?.headers).get("Authorization");
      }),
    ).toEqual(["Bearer test-old", "Bearer test-fresh"]);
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
