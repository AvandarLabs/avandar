/*
 * Shared fake Supabase query clients and page helpers for
 * createSupabaseRestClient unit tests.
 */
import { vi } from "vitest";
import { createSupabaseRestClient } from "../createSupabaseRestClient";
import type { SupabaseRestClientFactory } from "../createSupabaseRestClient";

/** Location tables that `createSupabaseRestClient` pages with keyset order. */
export const LOCATION_TABLES = [
  "datasets__geocoding_bindings",
  "datasets__geocoded_addresses",
] as const;

/** One recorded `from().select()` call made by a fake REST client. */
export type RecordedQuery = {
  table: string;
  selectColumns: string;
  order?: { column: string; ascending: boolean };
  gt?: { column: string; value: string };
  limit?: number;
  range?: { from: number; to: number };
};

/** Fake PostgREST error payload returned by a stubbed page response. */
export type FakeError = {
  message: string;
  details?: string;
  hint?: string;
  code?: string | null;
};

/** Fake page payload returned by a stubbed `selectAll` query. */
export type FakePageResponse = { data: unknown; error: FakeError | null };

type FactoryCall = { url: string; anonKey: string; accessToken: string };

type FakeSelectQuery = ReturnType<
  ReturnType<ReturnType<SupabaseRestClientFactory>["from"]>["select"]
>;

type ResolvedPageResponse = Awaited<ReturnType<FakeSelectQuery["range"]>>;

/**
 * Builds a successful fake page response for `createSupabaseRestClient`
 * tests.
 */
export function okPage(data: unknown): FakePageResponse {
  return { data, error: null };
}

function _makeFakeSelectQuery(
  options: Readonly<{
    table: string;
    selectColumns: string;
    queries: RecordedQuery[];
    nextResponse: () => Promise<ResolvedPageResponse>;
  }>,
): FakeSelectQuery {
  const record: RecordedQuery = {
    table: options.table,
    selectColumns: options.selectColumns,
  };
  return {
    range: (from, to) => {
      record.range = { from, to };
      options.queries.push(record);
      return options.nextResponse();
    },
    order: (column, orderOptions) => {
      record.order = { column, ascending: orderOptions.ascending };
      return {
        gt: (gtColumn, gtValue) => {
          record.gt = { column: gtColumn, value: gtValue };
          return {
            limit: (pageSize) => {
              record.limit = pageSize;
              options.queries.push(record);
              return options.nextResponse();
            },
          };
        },
        limit: (pageSize) => {
          record.limit = pageSize;
          options.queries.push(record);
          return options.nextResponse();
        },
      };
    },
  };
}

/**
 * Builds a `createSupabaseRestClient` whose factory records queries and
 * returns the supplied fake pages in order.
 */
export function makeRestClient(
  options: Readonly<{
    pages?: readonly FakePageResponse[];
    pageSize?: number;
  }> = {},
): {
  client: ReturnType<typeof createSupabaseRestClient>;
  queries: RecordedQuery[];
  factoryCalls: FactoryCall[];
} {
  const pages = options.pages ?? [];
  const queries: RecordedQuery[] = [];
  const factoryCalls: FactoryCall[] = [];
  let pageIndex = 0;
  const nextResponse = (): Promise<ResolvedPageResponse> => {
    const response = pages[pageIndex] ?? okPage([]);
    pageIndex += 1;
    return Promise.resolve(response as ResolvedPageResponse);
  };
  const client = createSupabaseRestClient({
    url: "https://example.supabase.test",
    anonKey: "anon-key",
    pageSize: options.pageSize ?? 2,
    createClientFn: (clientOptions) => {
      factoryCalls.push({ ...clientOptions });
      return {
        from: (table) => {
          return {
            select: (selectColumns) => {
              return _makeFakeSelectQuery({
                table,
                selectColumns,
                queries,
                nextResponse,
              });
            },
          };
        },
      };
    },
  });
  return { client, queries, factoryCalls };
}

/**
 * Runs one failing keyset `selectAll` and returns the thrown error plus
 * captured `console.error` text.
 */
export async function captureKeysetError(
  options: Readonly<{ table: string; error: FakeError }>,
): Promise<{ isError: boolean; message: string; logged: string }> {
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = makeRestClient({
    pages: [{ data: null, error: options.error }],
  });
  const caught = await client
    .selectAll({ table: options.table, accessToken: "access-token" })
    .catch((error: unknown) => {
      console.error(error);
      return error;
    });
  const logged = errorSpy.mock.calls.flat().map(String).join("\n");
  errorSpy.mockRestore();
  return {
    isError: caught instanceof Error,
    message: caught instanceof Error ? caught.message : String(caught),
    logged,
  };
}
