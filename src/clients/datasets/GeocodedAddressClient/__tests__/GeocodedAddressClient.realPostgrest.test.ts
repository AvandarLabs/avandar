/**
 * Integration tests driving real `@supabase/supabase-js` `PostgrestClient`
 * responses and `fetch` rejections through `GeocodedAddressClient` and
 * `CatalogReads` without making real network calls.
 */

import { createClient } from "@supabase/supabase-js";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpClientError } from "$/utils/HttpClientFactory/HttpClientError";
import {
  DATASET_ID,
  FICTION,
  MODELS,
  R0,
  spyConsole,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import {
  getHttpAuthDeniedStatusFromError,
  isLocationAuthDeniedError,
  isTransientFoundLocationTransportError,
  LocationAuthDeniedError,
} from "@/clients/datasets/GeocodedAddressClient/awaitSanitizedFoundLocationWebCall";
import { createGeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import {
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Database } from "$/types/database.types";
import type { SqliteTransport } from "@avandar/clients";

type FetchStub = typeof fetch;

const UNUSED_SQLITE: SqliteTransport = {
  query: vi.fn(),
  run: vi.fn(),
};

function _createRealWebClient(
  options: Readonly<{ fetchStub: FetchStub; isOnline?: () => boolean }>,
) {
  const dbClient = createClient<Database>(
    "http://localhost:54321",
    "test-anon-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: options.fetchStub },
    },
  );
  return createGeocodedAddressClient({
    getDbClient: () => {
      return dbClient;
    },
    isDesktop: () => {
      return false;
    },
    isOnline: options.isOnline,
    sqliteTransport: UNUSED_SQLITE,
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
});

describe("GeocodedAddressClient real PostgrestClient behavior", () => {
  it.each([
    [
      "HTTP 401 JSON without code",
      401,
      JSON.stringify({ message: `Unauthorized ${FICTION.addressText}` }),
      "application/json",
    ],
    [
      "HTTP 403 JSON without code",
      403,
      JSON.stringify({ message: `Forbidden ${FICTION.addressText}` }),
      "application/json",
    ],
    [
      "HTTP 401 plain text",
      401,
      `Unauthorized ${FICTION.addressText}`,
      "text/plain",
    ],
    [
      "HTTP 403 plain text",
      403,
      `Forbidden ${FICTION.addressText}`,
      "text/plain",
    ],
    ["HTTP 401 empty body", 401, "", "text/plain"],
    ["HTTP 403 empty body", 403, "", "text/plain"],
  ] as const)(
    "throws PII-free LocationAuthDeniedError on real Postgrest %s",
    async (_label, status, body, contentType) => {
      const spies = spyConsole();
      const client = _createRealWebClient({
        fetchStub: async () => {
          return new Response(body, {
            status,
            headers: { "content-type": contentType },
          });
        },
        isOnline: () => {
          return false;
        },
      });

      const thrown = await client
        .withLogger()
        .getAllByDatasetId({ datasetId: DATASET_ID })
        .catch((error: unknown) => {
          return error;
        });

      expect(isTransientFoundLocationTransportError(thrown)).toBe(false);
      expect(isLocationAuthDeniedError(thrown)).toBe(true);
      expect(thrown).toBeInstanceOf(LocationAuthDeniedError);
      expect(thrown).toMatchObject({
        name: "LocationAuthDeniedError",
        message: "Failed to read found locations",
        status,
      });
      expect(thrown).not.toHaveProperty("cause");
      expect(thrown).not.toHaveProperty("details");
      expect(thrown).not.toHaveProperty("hint");
      expect(thrown).not.toHaveProperty("code");
      spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
    },
  );

  it.each([
    [
      "offline Chrome TypeError Failed to fetch",
      new TypeError(`Failed to fetch: ${FICTION.addressText}`),
      false,
      "offline",
    ],
    [
      "offline Safari TypeError Load failed",
      new TypeError("Load failed"),
      false,
      "offline",
    ],
    [
      "DOMException TimeoutError",
      new DOMException(`Timed out ${FICTION.addressText}`, "TimeoutError"),
      true,
      "timeout",
    ],
    [
      "TypeError fetch failed with ECONNREFUSED cause",
      new TypeError("fetch failed", {
        cause: Object.assign(new Error("connect ECONNREFUSED"), {
          code: "ECONNREFUSED",
        }),
      }),
      true,
      "network",
    ],
    [
      "TypeError fetch failed with UND_ERR_CONNECT_TIMEOUT cause",
      new TypeError("fetch failed", {
        cause: Object.assign(new Error("connect timeout"), {
          code: "UND_ERR_CONNECT_TIMEOUT",
        }),
      }),
      true,
      "timeout",
    ],
    [
      "HttpClientError network",
      new HttpClientError({ kind: "network", method: "GET" }),
      true,
      "network",
    ],
  ] as const)(
    "classifies real Postgrest fetch rejection %s as FoundLocationTransientTransportError",
    async (_label, fetchError, isOnline, expectedReason) => {
      vi.useFakeTimers();
      const spies = spyConsole();
      const client = _createRealWebClient({
        fetchStub: async () => {
          throw fetchError;
        },
        isOnline: () => {
          return isOnline;
        },
      });

      const pending = client
        .withLogger()
        .getAllByDatasetId({ datasetId: DATASET_ID })
        .catch((error: unknown) => {
          return error;
        });
      await vi.runAllTimersAsync();
      const thrown = await pending;

      expect(isTransientFoundLocationTransportError(thrown)).toBe(true);
      expect(isLocationAuthDeniedError(thrown)).toBe(false);
      expect(thrown).toMatchObject({
        name: "FoundLocationTransientTransportError",
        message: "Failed to read found locations",
        reason: expectedReason,
      });
      expect(thrown).not.toHaveProperty("cause");
      expect(thrown).not.toHaveProperty("details");
      expect(thrown).not.toHaveProperty("hint");
      spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
    },
  );

  it.each([
    [
      "AbortError DOMException while offline",
      new DOMException("Aborted", "AbortError"),
    ],
    [
      "TypeError caused by AbortError while offline",
      new TypeError("Failed to fetch", {
        cause: new DOMException("cancelled", "AbortError"),
      }),
    ],
    [
      "programming TypeError while offline",
      new TypeError("Cannot read properties of undefined"),
    ],
    ["plain Error Failed to fetch while offline", new Error("Failed to fetch")],
  ] as const)(
    "never classifies real Postgrest %s as transient",
    async (_label, fetchError) => {
      vi.useFakeTimers();
      const client = _createRealWebClient({
        fetchStub: async () => {
          throw fetchError;
        },
        isOnline: () => {
          return false;
        },
      });
      const pending = client
        .getAllByDatasetId({ datasetId: DATASET_ID })
        .catch((error: unknown) => {
          return error;
        });
      await vi.runAllTimersAsync();
      const thrown = await pending;

      expect(isTransientFoundLocationTransportError(thrown)).toBe(false);
      expect(isLocationAuthDeniedError(thrown)).toBe(false);
      expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).message).toBe("Failed to read found locations");
    },
  );

  it("preserves verified warm offline snapshot reuse in CatalogReads on real Postgrest fetch rejection", async () => {
    vi.useFakeTimers();
    let online = true;
    const rowForWorkspace = { ...R0, workspace_id: LOCATED_WORKSPACE_ID };
    const wsClient = _createRealWebClient({
      fetchStub: async () => {
        if (!online) {
          throw new TypeError("Failed to fetch");
        }
        return new Response(JSON.stringify([rowForWorkspace]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
      isOnline: () => {
        return online;
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 6 * 60 * 1000, retry: false } },
    });
    LocationReadScope.setDependenciesForTest({
      queryClient,
      duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
      waitForPlatform: async () => {
        return "web";
      },
      isDesktop: () => {
        return false;
      },
    });
    CatalogReads.setDependenciesForTest({
      queryClient,
      waitForPlatform: async () => {
        return "web";
      },
      isOnline: () => {
        return online;
      },
      getFoundLocationsByDatasetId: (params) => {
        return wsClient.getAllByDatasetId(params);
      },
    });
    LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
    const binding = makeLocationSettingsForTest({
      datasetId: DATASET_ID,
      workspaceId: LOCATED_WORKSPACE_ID,
    });
    const ticket = LocationReadScope.capture({
      userId: LOCATED_USER_ID,
      workspaceId: LOCATED_WORKSPACE_ID,
      datasetId: DATASET_ID,
      platform: "web",
    });

    const first = await CatalogReads.readFoundLocations(ticket, binding);
    expect(first).toHaveLength(1);
    expect(first[0]?.id).toBe(MODELS[0]?.id);

    online = false;
    await vi.advanceTimersByTimeAsync(7 * 60 * 1000);
    const pendingSecond = CatalogReads.readFoundLocations(ticket, binding);
    pendingSecond.catch(() => {});
    await vi.runAllTimersAsync();
    const second = await pendingSecond;
    expect(second).toEqual(first);
    queryClient.clear();
  });

  it.each([500, 503] as const)(
    "does not classify HTTP %d JSON payload carrying statusCode or cause as LocationAuthDeniedError",
    async (status) => {
      vi.useFakeTimers();
      const client = _createRealWebClient({
        fetchStub: async () => {
          return new Response(
            JSON.stringify({
              message: "upstream failed",
              statusCode: 401,
              cause: { status: 403 },
            }),
            { status, headers: { "content-type": "application/json" } },
          );
        },
        isOnline: () => {
          return true;
        },
      });
      const pending = client
        .getAllByDatasetId({ datasetId: DATASET_ID })
        .catch((error: unknown) => {
          return error;
        });
      await vi.runAllTimersAsync();
      const thrown = await pending;

      expect(isLocationAuthDeniedError(thrown)).toBe(false);
      expect(isTransientFoundLocationTransportError(thrown)).toBe(false);
      expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).name).toBe("Error");
      expect((thrown as Error).message).toBe("Failed to read found locations");
      expect(thrown).not.toHaveProperty("status");
      expect(thrown).not.toHaveProperty("statusCode");
      expect(thrown).not.toHaveProperty("cause");
      expect(
        getHttpAuthDeniedStatusFromError(
          Object.assign(new Error("server error"), { status, statusCode: 401 }),
        ),
      ).toBeUndefined();
    },
  );
});
