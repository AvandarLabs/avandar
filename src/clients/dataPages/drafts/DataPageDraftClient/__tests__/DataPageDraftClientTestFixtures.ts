import { vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createDataPageDraftClient } from "../DataPageDraftClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { DataPageDraftClientDependencies } from "../DataPageDraftClient.types";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

/** The page read, edited, or copied by the draft client tests. */
export const DATA_PAGE_ID =
  "34000000-0000-4000-8000-000000000001" as DataPage.Id;
/** The workspace used by the draft transport fixtures. */
export const WORKSPACE_ID =
  "34000000-0000-4000-8000-000000000002" as Workspace.Id;
/** The initial signed-in account in the draft client tests. */
export const USER_ID = "34000000-0000-4000-8000-000000000003";
/** The initial account's workspace profile in SQLite tests. */
export const PROFILE_ID = "34000000-0000-4000-8000-000000000004";
/** The edited draft a test sends to the save transport. */
export const DOCUMENT = {
  ...DataPageDocument.makeEmpty(),
  /** Title used for writes that update the draft. */
  header: { title: "New title" },
};
/** The stored fixture used to check that transport preserves JSON. */
export const STORED = {
  /** Title of the stored draft before an edit. */
  header: { title: "Stored title" },
  /** A stored snake-case key. */
  case_type_id: "case-type",
  /** A stored top-level null. */
  optional_value: null,
  /** A nested object with a null value. */
  nested: { field_name: null },
};

/** Builds an authenticated session for draft transport tests. */
export function makeSession(accessToken = "test-token"): Session {
  return createPartialDoubleForTest<Session>({
    access_token: accessToken,
    user: { id: USER_ID },
  });
}

function _createRestRequests() {
  const queryOps: Array<[string, ...unknown[]]> = [];
  const requestHeaders: Array<[string, string]> = [];
  const response = { data: null as unknown, error: null as unknown };
  const completeRequest = vi.fn(
    async (): Promise<typeof response & { count?: number | null }> => {
      if (response.error) {
        throw response.error;
      }
      return response;
    },
  );
  const rpc = vi.fn(() => {
    const request = Object.assign(Promise.resolve(response), {
      setHeader: (name: string, value: string) => {
        requestHeaders.push([name, value]);
        return request;
      },
      throwOnError: completeRequest,
    });
    return request;
  });
  const record = (method: string) => {
    return (...args: unknown[]) => {
      queryOps.push([method, ...args]);
      return builder;
    };
  };
  const builder = {
    select: record("select"),
    eq: record("eq"),
    order: record("order"),
    gt: record("gt"),
    limit: record("limit"),
    maybeSingle: record("maybeSingle"),
    retry: record("retry"),
    setHeader: (name: string, value: string) => {
      requestHeaders.push([name, value]);
      return builder;
    },
    throwOnError: completeRequest,
  };
  return { response, queryOps, requestHeaders, completeRequest, rpc, record };
}

function _createWebTransport() {
  const { record, rpc, ...requests } = _createRestRequests();
  const listeners = new Set<
    (event: AuthChangeEvent, session: Session | null) => void
  >();
  const getSession = vi.fn(async () => {
    return { data: { session: makeSession() }, error: null };
  });
  const db = createPartialDoubleForTest<AvaSupabaseDBClient>({
    from: record("from"),
    rpc,
    auth: {
      getSession,
      onAuthStateChange: (
        listener: (event: AuthChangeEvent, session: Session | null) => void,
      ) => {
        listeners.add(listener);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                return listeners.delete(listener);
              },
            },
          },
        };
      },
    },
  });
  const authChanged = (
    event: AuthChangeEvent,
    session: Session | null,
  ): void => {
    listeners.forEach((listener) => {
      return listener(event, session);
    });
  };
  return { ...requests, db, rpc, getSession, listeners, authChanged };
}

function _createNativeTransport() {
  const fetch = vi.fn(async () => {
    return new Response("1");
  });
  const transaction = vi.fn(async () => {
    return {
      results: [{ changes: 1 }, { changes: 1 }],
    };
  });
  const query = vi.fn<
    DataPageDraftClientDependencies["sqliteTransport"]["query"]
  >(async () => {
    return { rows: [] };
  });
  const waitForPlatform = vi.fn(async () => {
    return "web" as const;
  });
  return { fetch, transaction, query, waitForPlatform };
}

function _makeAuthSubscription(
  listeners: ReturnType<typeof _createWebTransport>["listeners"],
): DataPageDraftClientDependencies["onAuthStateChange"] {
  return (callback) => {
    listeners.add(callback);
    return {
      id: "draft-test",
      callback,
      unsubscribe: () => {
        listeners.delete(callback);
      },
    };
  };
}

function _createTestDraftClient(
  options: Readonly<{
    transport: ReturnType<typeof _createWebTransport>;
    native: ReturnType<typeof _createNativeTransport>;
    overrides: Partial<DataPageDraftClientDependencies>;
  }>,
): ReturnType<typeof createDataPageDraftClient> {
  const { transport, native, overrides } = options;
  const client = createDataPageDraftClient({
    getDbClient: () => {
      return transport.db;
    },
    getApiUrl: () => {
      return "https://example.test";
    },
    getApiKey: () => {
      return "test-api-key";
    },
    fetch: native.fetch,
    transaction: native.transaction,
    handoffTransaction: () => {
      return false;
    },
    sqliteTransport: { query: native.query, run: vi.fn() },
    getCurrentSession: async () => {
      return makeSession();
    },
    onAuthStateChange: _makeAuthSubscription(transport.listeners),
    waitForPlatform: native.waitForPlatform,
    isDesktop: () => {
      return false;
    },
    isElectrobunPage: () => {
      return false;
    },
    isDesktopAuthReady: () => {
      return true;
    },
    ...overrides,
  });
  return client;
}

type ClientTestHarness = Omit<
  ReturnType<typeof _createWebTransport>,
  "db" | "listeners"
> &
  ReturnType<typeof _createNativeTransport> & {
    client: ReturnType<typeof createDataPageDraftClient>;
  };

/** Gives each draft client test isolated transport and authentication. */
export function createTestClient(
  overrides: Partial<DataPageDraftClientDependencies> = {},
): ClientTestHarness {
  const { db, listeners, ...requests } = _createWebTransport();
  const transport = { ...requests, db, listeners };
  const native = _createNativeTransport();
  const client = _createTestDraftClient({ transport, native, overrides });
  return { ...requests, ...native, client };
}
