import { vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createDataPageDraftClient } from "../DataPageDraftClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import type { DataPageDraftClientDependencies } from "../DataPageDraftClient.types";

export const DATA_PAGE_ID = "34000000-0000-4000-8000-000000000001" as DataPage.Id;
export const WORKSPACE_ID = "34000000-0000-4000-8000-000000000002" as Workspace.Id;
export const USER_ID = "34000000-0000-4000-8000-000000000003";
export const PROFILE_ID = "34000000-0000-4000-8000-000000000004";
export const DOCUMENT = {
  ...DataPageDocument.makeEmpty(),
  header: { title: "New title" },
};
export const STORED = {
  header: { title: "Stored title" },
  case_type_id: "case-type",
  optional_value: null,
  nested: { field_name: null },
};

/** Builds an authenticated session for draft transport tests. */
export function makeSession(accessToken = "test-token"): Session {
  return createPartialDoubleForTest<Session>({
    access_token: accessToken,
    user: { id: USER_ID },
  });
}

/** Gives each client test isolated transport and authentication boundaries. */
export function createTestClient(
  overrides: Partial<DataPageDraftClientDependencies> = {},
) {
  const queryOps: Array<[string, ...unknown[]]> = [];
  const requestHeaders: Array<[string, string]> = [];
  const response = { data: null as unknown, error: null as unknown };
  const completeRequest = vi.fn(async () => {
    if (response.error) {
      throw response.error;
    }
    return response;
  });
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
    setHeader: (name: string, value: string) => {
      requestHeaders.push([name, value]);
      return builder;
    },
    throwOnError: completeRequest,
  };
  const listeners = new Set<(event: AuthChangeEvent, session: Session | null) => void>();
  const getSession = vi.fn(async () => {
    return { data: { session: makeSession() }, error: null };
  });
  const db = createPartialDoubleForTest<AvaSupabaseDBClient>({
    from: record("from"),
    rpc,
    auth: {
      getSession,
      onAuthStateChange: (listener: (event: AuthChangeEvent, session: Session | null) => void) => {
        listeners.add(listener);
        return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } };
      },
    },
  });
  const fetch = vi.fn(async () => new Response("1"));
  const transaction = vi.fn(async () => ({ results: [{ changes: 1 }, { changes: 1 }] }));
  const query = vi.fn(async () => ({ rows: [] as Array<Record<string, unknown>> }));
  const waitForPlatform = vi.fn(async () => "web" as const);
  const client = createDataPageDraftClient({
    getDbClient: () => db,
    getApiUrl: () => "https://example.test",
    getApiKey: () => "test-api-key",
    fetch,
    transaction,
    handoffTransaction: () => false,
    sqliteTransport: { query, run: vi.fn() },
    getCurrentSession: async () => makeSession(),
    onAuthStateChange: (callback) => {
      listeners.add(callback);
      return { id: "draft-test", callback, unsubscribe: () => { listeners.delete(callback); } };
    },
    waitForPlatform,
    isDesktop: () => false,
    isElectrobunPage: () => false,
    isDesktopAuthReady: () => true,
    ...overrides,
  });
  return {
    client,
    response,
    queryOps,
    requestHeaders,
    completeRequest,
    rpc,
    fetch,
    transaction,
    query,
    getSession,
    waitForPlatform,
    authChanged: (event: AuthChangeEvent, session: Session | null) => {
      listeners.forEach((listener) => listener(event, session));
    },
  };
}
