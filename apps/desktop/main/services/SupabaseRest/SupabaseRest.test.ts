/*
 * Unit tests for keyset-ordered and range-paginated snapshot reads in
 * SupabaseRest.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseRestClient } from "./SupabaseRest";
import type { SupabaseRestClientFactory } from "./SupabaseRest";

const LOCATION_TABLES = [
  "datasets__geocoding_bindings",
  "datasets__geocoded_addresses",
] as const;

type RecordedQuery = {
  table: string;
  selectColumns: string;
  order?: { column: string; ascending: boolean };
  gt?: { column: string; value: string };
  limit?: number;
  range?: { from: number; to: number };
};

type FakeError = {
  message: string;
  details?: string;
  hint?: string;
  code?: string | null;
};

type FakePageResponse = { data: unknown; error: FakeError | null };

type FactoryCall = { url: string; anonKey: string; accessToken: string };

type FakeSelectQuery = ReturnType<
  ReturnType<ReturnType<SupabaseRestClientFactory>["from"]>["select"]
>;

type ResolvedPageResponse = Awaited<ReturnType<FakeSelectQuery["range"]>>;

function _ok(data: unknown): FakePageResponse {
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

function _makeRestClient(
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
    const response = pages[pageIndex] ?? _ok([]);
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

async function _captureKeysetError(
  options: Readonly<{ table: string; error: FakeError }>,
): Promise<{ isError: boolean; message: string; logged: string }> {
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client } = _makeRestClient({
    pages: [{ data: null, error: options.error }],
  });
  const caught = await client
    .selectAll(options.table, "access-token")
    .catch((err: unknown) => {
      console.error(err);
      return err;
    });
  const logged = errorSpy.mock.calls.flat().map(String).join("\n");
  errorSpy.mockRestore();
  return {
    isError: caught instanceof Error,
    message: caught instanceof Error ? caught.message : String(caught),
    logged,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createSupabaseRestClient", () => {
  it.each([
    {
      table: "datasets__geocoding_bindings",
      pages: [
        _ok([
          { id: "0001", dataset_id: "ds-1" },
          { id: "0002", dataset_id: "ds-2" },
        ]),
        _ok([{ id: "0003", dataset_id: "ds-3" }]),
      ],
      expectedRows: [
        { id: "0001", dataset_id: "ds-1" },
        { id: "0002", dataset_id: "ds-2" },
        { id: "0003", dataset_id: "ds-3" },
      ],
      secondCursor: "0002",
    },
    {
      table: "datasets__geocoded_addresses",
      pages: [
        _ok([
          { id: "addr-1", address_text: "221B Baker Street" },
          { id: "addr-2", address_text: "10 Example Lane" },
        ]),
        _ok([]),
      ],
      expectedRows: [
        { id: "addr-1", address_text: "221B Baker Street" },
        { id: "addr-2", address_text: "10 Example Lane" },
      ],
      secondCursor: "addr-2",
    },
  ])(
    "returns every $table row from id-ordered keyset queries and no range calls",
    async ({ table, pages, expectedRows, secondCursor }) => {
      const { client, queries, factoryCalls } = _makeRestClient({ pages });

      const rows = await client.selectAll(table, "access-token");

      expect(factoryCalls).toEqual([
        {
          url: "https://example.supabase.test",
          anonKey: "anon-key",
          accessToken: "access-token",
        },
      ]);
      expect(rows).toEqual(expectedRows);
      expect(queries).toEqual([
        {
          table,
          selectColumns: "*",
          order: { column: "id", ascending: true },
          limit: 2,
        },
        {
          table,
          selectColumns: "*",
          order: { column: "id", ascending: true },
          gt: { column: "id", value: secondCursor },
          limit: 2,
        },
      ]);
    },
  );

  it("keeps range pagination for non-location tables", async () => {
    const { client, queries } = _makeRestClient({
      pages: [_ok([{ id: "d1" }, { id: "d2" }]), _ok([{ id: "d3" }])],
    });

    const rows = await client.selectAll("datasets", "access-token");

    expect(rows).toEqual([{ id: "d1" }, { id: "d2" }, { id: "d3" }]);
    expect(queries).toEqual([
      { table: "datasets", selectColumns: "*", range: { from: 0, to: 1 } },
      { table: "datasets", selectColumns: "*", range: { from: 2, to: 3 } },
    ]);
  });

  it("rejects keyset pages containing a missing or non-string id", async () => {
    const { client } = _makeRestClient({ pages: [_ok([{ id: 123 }])] });

    await expect(
      client.selectAll("datasets__geocoded_addresses", "access-token"),
    ).rejects.toThrow("missing a string id");
  });

  it("rejects keyset pages that repeat or fail to advance past the previous boundary id", async () => {
    const { client } = _makeRestClient({
      pages: [
        _ok([
          { id: "0001", address_text: "221B Baker Street" },
          { id: "0002", address_text: "10 Example Lane" },
        ]),
        _ok([
          { id: "0002", address_text: "10 Example Lane" },
          { id: "0003", address_text: "30 Mock Road" },
        ]),
      ],
    });

    await expect(
      client.selectAll("datasets__geocoded_addresses", "access-token"),
    ).rejects.toThrow("duplicate or non-advancing id boundary");
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 1_001])(
    "rejects out-of-range or non-integer pageSize %s",
    (pageSize) => {
      expect(() => {
        return _makeRestClient({ pageSize });
      }).toThrow("pageSize must be an integer between 1 and 1000");
    },
  );

  it.each([1, 1_000])(
    "accepts boundary pageSize %s as the query limit",
    async (pageSize) => {
      const { client, queries } = _makeRestClient({
        pages: [_ok([])],
        pageSize,
      });

      expect(
        await client.selectAll("datasets__geocoded_addresses", "access-token"),
      ).toEqual([]);
      expect(queries[0]?.limit).toBe(pageSize);
    },
  );

  it.each(LOCATION_TABLES)(
    "throws identical fixed text omitting unvetted Supabase error fields for %s",
    async (table) => {
      const errA = {
        message: "221B Dummy Street",
        details: "dummy-detail-alpha",
        hint: "dummy-hint-alpha",
        code: "unvetted_alpha",
      };
      const errB = {
        message: "999 Other Road",
        details: "dummy-detail-beta",
        hint: "dummy-hint-beta",
        code: "pgrst301",
      };
      const a = await _captureKeysetError({ table, error: errA });
      const b = await _captureKeysetError({ table, error: errB });

      expect(a.isError).toBe(true);
      expect(b.isError).toBe(true);
      expect(a.message).toBe(
        `Supabase selectAll ${table} failed (keyset page 0)`,
      );
      expect(b.message).toBe(a.message);
      const output = [a.message, a.logged, b.message, b.logged].join("\n");
      [...Object.values(errA), ...Object.values(errB)].forEach((marker) => {
        expect(output).not.toContain(marker);
      });
    },
  );

  it.each(
    LOCATION_TABLES.flatMap((table) => {
      return ["42501", "PGRST301"].map((code) => {
        return { table, code };
      });
    }),
  )(
    "includes vetted code $code and omits message text on $table keyset errors",
    async ({ table, code }) => {
      const result = await _captureKeysetError({
        table,
        error: {
          message: "221B Secret Message",
          details: "secret-detail",
          hint: "secret-hint",
          code,
        },
      });

      expect(result.isError).toBe(true);
      expect(result.message).toBe(
        `Supabase selectAll ${table} failed (keyset page 0, code ${code})`,
      );
      ["221B Secret Message", "secret-detail", "secret-hint"].forEach(
        (marker) => {
          expect(`${result.message}\n${result.logged}`).not.toContain(marker);
        },
      );
    },
  );

  it.each(LOCATION_TABLES)(
    "accepts genuine empty arrays on first and later keyset pages for %s",
    async (table) => {
      const firstEmpty = _makeRestClient({ pages: [_ok([])] });
      expect(await firstEmpty.client.selectAll(table, "access-token")).toEqual(
        [],
      );
      const laterEmpty = _makeRestClient({
        pages: [_ok([{ id: "0001" }, { id: "0002" }]), _ok([])],
      });
      expect(await laterEmpty.client.selectAll(table, "access-token")).toEqual([
        { id: "0001" },
        { id: "0002" },
      ]);
    },
  );

  it.each(
    LOCATION_TABLES.flatMap((table) => {
      return [
        {
          table,
          label: "null first page",
          pages: [_ok(null)],
          expectedPage: 0,
        },
        {
          table,
          label: "null later page after a full page",
          pages: [_ok([{ id: "0001" }, { id: "0002" }]), _ok(null)],
          expectedPage: 1,
        },
        {
          table,
          label: "non-array data",
          pages: [_ok({ id: "0001" })],
          expectedPage: 0,
        },
      ];
    }),
  )("rejects $label for $table", async ({ table, pages, expectedPage }) => {
    const { client } = _makeRestClient({ pages });
    await expect(client.selectAll(table, "access-token")).rejects.toThrow(
      `Supabase selectAll ${table} failed (keyset page ${expectedPage}): expected array response`,
    );
  });
});
