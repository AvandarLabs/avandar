import { createClient, FunctionsHttpError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBrowserServerApiClient } from "$/ServerApiClient/createBrowserServerApiClient.ts";
import { GeocodeRequestError } from "$/ServerApiClient/index.ts";
import {
  ServerApiSessionRefresher,
  SessionExpiredError,
} from "$/ServerApiClient/ServerApiSessionRefresher.ts";

const { fakeDbClient } = vi.hoisted(() => {
  return {
    fakeDbClient: {
      rpc: vi.fn(),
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

function unauthorized() {
  return {
    data: null,
    error: new FunctionsHttpError(new Response(null, { status: 401 })),
  };
}

function ok<T>(data: T) {
  return { data, error: null };
}

function refreshedSession() {
  return {
    data: { session: { access_token: "fresh" }, user: {} },
    error: null,
  };
}

function refreshFailed() {
  return { data: { session: null, user: null }, error: new Error("no token") };
}

describe("createBrowserServerApiClient invokeFunction 401 handling", () => {
  beforeEach(() => {
    ServerApiSessionRefresher.setOnExpired(undefined);
  });
  afterEach(() => {
    vi.clearAllMocks();
    ServerApiSessionRefresher.setOnExpired(undefined);
  });

  it("returns data without refreshing when the call succeeds", async () => {
    fakeDbClient.functions.invoke.mockResolvedValueOnce(ok({ ok: true }));
    const client = createBrowserServerApiClient();

    const result = await client.invokeFunction({
      route: "fake/route",
      method: "GET",
    });

    expect(result).toEqual({ ok: true });
    expect(fakeDbClient.auth.refreshSession).not.toHaveBeenCalled();
  });

  it.each(["fake/route", "geocode/search"])(
    "refreshes once and returns the retried data on %s",
    async (route) => {
      fakeDbClient.functions.invoke
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(ok({ candidates: [] }));
      fakeDbClient.auth.refreshSession.mockResolvedValueOnce(
        refreshedSession(),
      );
      const client = createBrowserServerApiClient();

      const result = await client.invokeFunction({
        route,
        method: "POST",
      });

      expect(result).toEqual({ candidates: [] });
      expect(fakeDbClient.auth.refreshSession).toHaveBeenCalledTimes(1);
      expect(fakeDbClient.functions.invoke).toHaveBeenCalledTimes(2);
    },
  );

  it.each(["support/featurebase-jwt", "geocode/search"])(
    "throws SessionExpiredError when refresh fails on %s",
    async (route) => {
      fakeDbClient.functions.invoke.mockResolvedValueOnce(unauthorized());
      fakeDbClient.auth.refreshSession.mockResolvedValueOnce(refreshFailed());
      const onExpired = vi.fn();
      ServerApiSessionRefresher.setOnExpired(onExpired);
      const client = createBrowserServerApiClient();

      await expect(
        client.invokeFunction({
          route,
          method: "POST",
        }),
      ).rejects.toBeInstanceOf(SessionExpiredError);
      expect(onExpired).toHaveBeenCalledTimes(1);
      // No retry happened because there was no fresh session.
      expect(fakeDbClient.functions.invoke).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["fake/route", "geocode/search"])(
    "throws SessionExpiredError when %s retries with a 401",
    async (route) => {
      fakeDbClient.functions.invoke
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(unauthorized());
      fakeDbClient.auth.refreshSession.mockResolvedValueOnce(
        refreshedSession(),
      );
      const client = createBrowserServerApiClient();

      await expect(
        client.invokeFunction({ route, method: "POST" }),
      ).rejects.toBeInstanceOf(SessionExpiredError);
      // Retried exactly once; did not loop.
      expect(fakeDbClient.functions.invoke).toHaveBeenCalledTimes(2);
      expect(fakeDbClient.auth.refreshSession).toHaveBeenCalledTimes(1);
    },
  );

  it("does not refresh on a non-401 error", async () => {
    fakeDbClient.functions.invoke.mockResolvedValueOnce({
      data: null,
      error: new FunctionsHttpError(new Response(null, { status: 500 })),
    });
    const client = createBrowserServerApiClient();

    const pending = client.invokeFunction({
      route: "fake/route",
      method: "GET",
    });
    await expect(pending).rejects.toThrow(
      "serverApi.invokeFunction('fake/route') failed:",
    );
    await expect(pending).rejects.not.toBeInstanceOf(GeocodeRequestError);
    expect(fakeDbClient.auth.refreshSession).not.toHaveBeenCalled();
  });

  it("shares a single refresh across concurrent 401s", async () => {
    // Both initial calls 401; both retries succeed. The refresh must run once.
    fakeDbClient.functions.invoke
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(ok({ callIndex: 1 }))
      .mockResolvedValueOnce(ok({ callIndex: 2 }));
    let resolveRefresh: (
      v: ReturnType<typeof refreshedSession>,
    ) => void = () => {};
    fakeDbClient.auth.refreshSession.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
    );
    const client = createBrowserServerApiClient();

    const p1 = client.invokeFunction({ route: "fake/route", method: "GET" });
    const p2 = client.invokeFunction({
      route: "support/featurebase-jwt",
      method: "GET",
    });
    // Let both hit their 401 and await the shared refresh before it resolves.
    await Promise.resolve();
    resolveRefresh(refreshedSession());

    await Promise.all([p1, p2]);
    expect(fakeDbClient.auth.refreshSession).toHaveBeenCalledTimes(1);
  });
});

describe("createBrowserServerApiClient rpc", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("calls rpc with the Supabase client as its receiver", async () => {
    // supabase-js reads `this.rest` inside `rpc`, so a call detached from the
    // client throws before any request is sent.
    fakeDbClient.rpc.mockImplementationOnce(function (this: unknown) {
      if (this !== fakeDbClient) {
        throw new TypeError(
          "Cannot read properties of undefined (reading 'rest')",
        );
      }
      return Promise.resolve(ok({ workspaceId: "workspace-1" }));
    });
    const client = createBrowserServerApiClient();

    const result = await client.rpc("fake_rpc", { name: "Fake" });

    expect(result).toEqual({ workspaceId: "workspace-1" });
    expect(fakeDbClient.rpc).toHaveBeenCalledWith("fake_rpc", { name: "Fake" });
  });
});

const PRIVATE_SENTINEL = "synthetic-private-address-and-key";
const GEOCODE_INPUT = { text: "Rue de Rivoli", lang: "fr" };
const GEOCODE_REQUEST = {
  route: "geocode/search",
  method: "POST",
  body: JSON.stringify(GEOCODE_INPUT),
} as const;

function _mockSdkFetch(fetchImpl: typeof fetch): void {
  const supabase = createClient("https://api.example.test", "test-key", {
    global: { fetch: fetchImpl },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const functions = supabase.functions;
  fakeDbClient.functions.invoke.mockImplementation(
    functions.invoke.bind(functions),
  );
}

describe("geocode/search through the browser adapter", () => {
  afterEach(() => {
    vi.resetAllMocks();
    ServerApiSessionRefresher.setOnExpired(undefined);
  });

  it.each([400, 403, 429, 502, 503, 504])(
    "retains HTTP %i without exposing a gateway body or refreshing auth",
    async (status) => {
      const response = new Response(`<html>${PRIVATE_SENTINEL}`, { status });
      const readText = vi.spyOn(response, "text");
      const readJson = vi.spyOn(response, "json");
      fakeDbClient.functions.invoke.mockResolvedValueOnce({
        data: null,
        error: new FunctionsHttpError(response),
      });
      const client = createBrowserServerApiClient();
      const pending = client.invokeFunction(GEOCODE_REQUEST);
      await expect(pending).rejects.toBeInstanceOf(GeocodeRequestError);
      await expect(pending).rejects.toMatchObject({ status });
      await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
      expect(readText).not.toHaveBeenCalled();
      expect(readJson).not.toHaveBeenCalled();
      expect(fakeDbClient.auth.refreshSession).not.toHaveBeenCalled();
    },
  );

  it("preserves a relay gateway timeout as HTTP 504", async () => {
    _mockSdkFetch(
      vi.fn().mockResolvedValue(
        new Response(PRIVATE_SENTINEL, {
          status: 504,
          headers: { "x-relay-error": "true" },
        }),
      ),
    );
    await expect(
      createBrowserServerApiClient().invokeFunction(GEOCODE_REQUEST),
    ).rejects.toMatchObject({ status: 504 });
  });

  it.each([
    { header: "15", expected: 15 },
    { header: "0", expected: 0 },
    { header: "-1", expected: undefined },
    { header: "1.5", expected: undefined },
    { header: "9999999999999999999", expected: undefined },
    { header: PRIVATE_SENTINEL, expected: undefined },
  ])(
    "exposes only a validated Retry-After number for $header",
    async ({ header, expected }) => {
      const response = new Response(PRIVATE_SENTINEL, {
        status: 429,
        headers: { "Retry-After": header },
      });
      _mockSdkFetch(vi.fn().mockResolvedValue(response));
      const pending =
        createBrowserServerApiClient().invokeFunction(GEOCODE_REQUEST);
      await expect(pending).rejects.toMatchObject({
        status: 429,
        retryAfterSeconds: expected,
      });
      await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
    },
  );

  it("sanitizes an invocation rejected before receiving a response", async () => {
    fakeDbClient.functions.invoke.mockRejectedValueOnce(
      new Error(PRIVATE_SENTINEL),
    );
    const pending =
      createBrowserServerApiClient().invokeFunction(GEOCODE_REQUEST);
    await expect(pending).rejects.toMatchObject({ status: 0 });
    await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
  });

  it.each([
    { value: PRIVATE_SENTINEL, contentType: "application/json" },
    { value: PRIVATE_SENTINEL, contentType: "text/html" },
    {
      value: JSON.stringify({ message: PRIVATE_SENTINEL }),
      contentType: "application/json",
    },
  ])(
    "rejects a malformed success safely ($contentType, $value)",
    async ({ value, contentType }) => {
      _mockSdkFetch(
        vi.fn().mockResolvedValue(
          new Response(value, {
            headers: { "Content-Type": contentType },
          }),
        ),
      );
      const pending =
        createBrowserServerApiClient().invokeFunction(GEOCODE_REQUEST);
      await expect(pending).rejects.toMatchObject({ status: 502 });
      await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
    },
  );

  it("retries a genuine 401 and still preserves the second response's status", async () => {
    fakeDbClient.auth.refreshSession.mockResolvedValueOnce(refreshedSession());
    fakeDbClient.functions.invoke
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce({
        data: null,
        error: new FunctionsHttpError(new Response(null, { status: 504 })),
      });
    await expect(
      createBrowserServerApiClient().invokeFunction(GEOCODE_REQUEST),
    ).rejects.toMatchObject({ status: 504 });
    expect(fakeDbClient.auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(fakeDbClient.functions.invoke).toHaveBeenCalledTimes(2);
  });

  it("sanitizes a rejected refresh after a genuine 401", async () => {
    fakeDbClient.functions.invoke.mockResolvedValueOnce(unauthorized());
    fakeDbClient.auth.refreshSession.mockRejectedValueOnce(
      new Error(PRIVATE_SENTINEL),
    );
    const pending =
      createBrowserServerApiClient().invokeFunction(GEOCODE_REQUEST);
    await expect(pending).rejects.toMatchObject({ status: 0 });
    await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
    expect(fakeDbClient.functions.invoke).toHaveBeenCalledTimes(1);
  });

  it("does not replay an aborted request following a successful refresh", async () => {
    const controller = new AbortController();
    fakeDbClient.functions.invoke.mockResolvedValueOnce(unauthorized());
    fakeDbClient.auth.refreshSession.mockImplementationOnce(async () => {
      controller.abort(PRIVATE_SENTINEL);
      return refreshedSession();
    });
    const pending = createBrowserServerApiClient().invokeFunction({
      ...GEOCODE_REQUEST,
      signal: controller.signal,
    });
    await expect(pending).rejects.toMatchObject({ status: 0 });
    await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
    expect(fakeDbClient.functions.invoke).toHaveBeenCalledTimes(1);
  });

  it("does not invoke geocode with a signal that is already aborted", async () => {
    const controller = new AbortController();
    controller.abort(PRIVATE_SENTINEL);
    const pending = createBrowserServerApiClient().invokeFunction({
      ...GEOCODE_REQUEST,
      signal: controller.signal,
    });
    await expect(pending).rejects.toMatchObject({ status: 0 });
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
  });
});

describe("createBrowserServerApiClient rpc failures", () => {
  it("keeps the PostgREST error as the cause", async () => {
    const error = { code: "42501", message: "permission denied" };
    fakeDbClient.rpc.mockResolvedValueOnce({ data: null, error });
    const client = createBrowserServerApiClient();

    await expect(client.rpc("rpc_fake")).rejects.toMatchObject({
      message: "serverApi.rpc('rpc_fake') failed: permission denied",
      cause: error,
    });
  });
});
