/*
 * Unit tests for keyset-ordered and range-paginated snapshot reads in
 * SupabaseRest.
 */
import { describe, expect, it } from "vitest";
import { createSupabaseRestClient } from "./SupabaseRest";
import type { SupabaseRestClientFactory } from "./SupabaseRest";

type RecordedQuery = {
  table: string;
  selectColumns: string;
  order?: { column: string; ascending: boolean };
  gt?: { column: string; value: string };
  limit?: number;
  range?: { from: number; to: number };
};

type FakePageResponse = {
  data: Array<Record<string, unknown>> | null;
  error: { message: string } | null;
};

function _makeFakeSelectQuery(
  options: Readonly<{
    table: string;
    selectColumns: string;
    queries: RecordedQuery[];
    nextResponse: () => Promise<FakePageResponse>;
  }>,
): ReturnType<
  ReturnType<ReturnType<SupabaseRestClientFactory>["from"]>["select"]
> {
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
            limit: (count) => {
              record.limit = count;
              options.queries.push(record);
              return options.nextResponse();
            },
          };
        },
        limit: (count) => {
          record.limit = count;
          options.queries.push(record);
          return options.nextResponse();
        },
      };
    },
  };
}

function _makeFakeClientFactory(pages: readonly FakePageResponse[]): {
  createClientFn: SupabaseRestClientFactory;
  queries: RecordedQuery[];
  factoryCalls: Array<{ url: string; anonKey: string; accessToken: string }>;
} {
  const queries: RecordedQuery[] = [];
  const factoryCalls: Array<{
    url: string;
    anonKey: string;
    accessToken: string;
  }> = [];
  let pageIndex = 0;

  const nextResponse = (): Promise<FakePageResponse> => {
    const response = pages[pageIndex] ?? { data: [], error: null };
    pageIndex += 1;
    return Promise.resolve(response);
  };

  const createClientFn: SupabaseRestClientFactory = (options) => {
    factoryCalls.push({ ...options });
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
  };

  return { createClientFn, queries, factoryCalls };
}

describe("createSupabaseRestClient", () => {
  it("paginates datasets__geocoding_bindings with id-ordered keyset queries and no range calls", async () => {
    const { createClientFn, queries, factoryCalls } = _makeFakeClientFactory([
      {
        data: [
          { id: "0001", dataset_id: "ds-1" },
          { id: "0002", dataset_id: "ds-2" },
        ],
        error: null,
      },
      {
        data: [{ id: "0003", dataset_id: "ds-3" }],
        error: null,
      },
    ]);

    const client = createSupabaseRestClient({
      url: "https://example.supabase.test",
      anonKey: "anon-key",
      pageSize: 2,
      createClientFn,
    });

    const rows = await client.selectAll(
      "datasets__geocoding_bindings",
      "access-token",
    );

    expect(factoryCalls).toEqual([
      {
        url: "https://example.supabase.test",
        anonKey: "anon-key",
        accessToken: "access-token",
      },
    ]);
    expect(rows).toEqual([
      { id: "0001", dataset_id: "ds-1" },
      { id: "0002", dataset_id: "ds-2" },
      { id: "0003", dataset_id: "ds-3" },
    ]);
    expect(queries).toEqual([
      {
        table: "datasets__geocoding_bindings",
        selectColumns: "*",
        order: { column: "id", ascending: true },
        limit: 2,
      },
      {
        table: "datasets__geocoding_bindings",
        selectColumns: "*",
        order: { column: "id", ascending: true },
        gt: { column: "id", value: "0002" },
        limit: 2,
      },
    ]);
  });

  it("paginates datasets__geocoded_addresses with id-ordered keyset queries and stops on an empty final page", async () => {
    const { createClientFn, queries } = _makeFakeClientFactory([
      {
        data: [
          { id: "addr-1", address_text: "221B Baker Street" },
          { id: "addr-2", address_text: "10 Example Lane" },
        ],
        error: null,
      },
      {
        data: [],
        error: null,
      },
    ]);

    const client = createSupabaseRestClient({
      url: "https://example.supabase.test",
      anonKey: "anon-key",
      pageSize: 2,
      createClientFn,
    });

    const rows = await client.selectAll(
      "datasets__geocoded_addresses",
      "access-token",
    );

    expect(rows).toEqual([
      { id: "addr-1", address_text: "221B Baker Street" },
      { id: "addr-2", address_text: "10 Example Lane" },
    ]);
    expect(queries).toEqual([
      {
        table: "datasets__geocoded_addresses",
        selectColumns: "*",
        order: { column: "id", ascending: true },
        limit: 2,
      },
      {
        table: "datasets__geocoded_addresses",
        selectColumns: "*",
        order: { column: "id", ascending: true },
        gt: { column: "id", value: "addr-2" },
        limit: 2,
      },
    ]);
  });

  it("keeps range pagination for non-location tables", async () => {
    const { createClientFn, queries } = _makeFakeClientFactory([
      {
        data: [{ id: "d1" }, { id: "d2" }],
        error: null,
      },
      {
        data: [{ id: "d3" }],
        error: null,
      },
    ]);

    const client = createSupabaseRestClient({
      url: "https://example.supabase.test",
      anonKey: "anon-key",
      pageSize: 2,
      createClientFn,
    });

    const rows = await client.selectAll("datasets", "access-token");

    expect(rows).toEqual([{ id: "d1" }, { id: "d2" }, { id: "d3" }]);
    expect(queries).toEqual([
      {
        table: "datasets",
        selectColumns: "*",
        range: { from: 0, to: 1 },
      },
      {
        table: "datasets",
        selectColumns: "*",
        range: { from: 2, to: 3 },
      },
    ]);
  });

  it("rejects keyset pages containing a missing or non-string id", async () => {
    const { createClientFn } = _makeFakeClientFactory([
      {
        data: [{ id: 123 }],
        error: null,
      },
    ]);

    const client = createSupabaseRestClient({
      url: "https://example.supabase.test",
      anonKey: "anon-key",
      pageSize: 2,
      createClientFn,
    });

    await expect(
      client.selectAll("datasets__geocoded_addresses", "access-token"),
    ).rejects.toThrow("missing a string id");
  });

  it("rejects keyset pages that repeat or fail to advance past the previous boundary id", async () => {
    const { createClientFn } = _makeFakeClientFactory([
      {
        data: [
          { id: "0001", address_text: "221B Baker Street" },
          { id: "0002", address_text: "10 Example Lane" },
        ],
        error: null,
      },
      {
        data: [
          { id: "0002", address_text: "10 Example Lane" },
          { id: "0003", address_text: "30 Mock Road" },
        ],
        error: null,
      },
    ]);

    const client = createSupabaseRestClient({
      url: "https://example.supabase.test",
      anonKey: "anon-key",
      pageSize: 2,
      createClientFn,
    });

    await expect(
      client.selectAll("datasets__geocoded_addresses", "access-token"),
    ).rejects.toThrow("duplicate or non-advancing id boundary");
  });

  it("rejects non-positive or non-integer pageSize values", () => {
    const { createClientFn } = _makeFakeClientFactory([]);
    expect(() => {
      createSupabaseRestClient({
        url: "https://example.supabase.test",
        anonKey: "anon-key",
        pageSize: 0,
        createClientFn,
      });
    }).toThrow("pageSize must be a positive integer");
    expect(() => {
      createSupabaseRestClient({
        url: "https://example.supabase.test",
        anonKey: "anon-key",
        pageSize: 1.5,
        createClientFn,
      });
    }).toThrow("pageSize must be a positive integer");
  });

  it("rejects keyset pages when Supabase returns a query error", async () => {
    const { createClientFn } = _makeFakeClientFactory([
      {
        data: null,
        error: { message: "permission denied" },
      },
    ]);

    const client = createSupabaseRestClient({
      url: "https://example.supabase.test",
      anonKey: "anon-key",
      pageSize: 2,
      createClientFn,
    });

    await expect(
      client.selectAll("datasets__geocoding_bindings", "access-token"),
    ).rejects.toThrow("permission denied");
  });
});
