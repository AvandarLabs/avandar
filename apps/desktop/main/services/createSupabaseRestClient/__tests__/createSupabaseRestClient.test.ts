/*
 * Unit tests for keyset-ordered and range-paginated snapshot reads in
 * createSupabaseRestClient.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LOCATION_TABLES,
  captureKeysetError,
  makeRestClient,
  okPage,
} from "./createSupabaseRestClient.fixtures";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createSupabaseRestClient", () => {
  it.each([
    {
      table: "datasets__geocoding_bindings",
      pages: [
        okPage([
          { id: "0001", dataset_id: "ds-1" },
          { id: "0002", dataset_id: "ds-2" },
        ]),
        okPage([{ id: "0003", dataset_id: "ds-3" }]),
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
        okPage([
          { id: "addr-1", address_text: "221B Baker Street" },
          { id: "addr-2", address_text: "10 Example Lane" },
        ]),
        okPage([]),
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
      const { client, queries, factoryCalls } = makeRestClient({ pages });

      const rows = await client.selectAll({
        table,
        accessToken: "access-token",
      });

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
    const { client, queries } = makeRestClient({
      pages: [okPage([{ id: "d1" }, { id: "d2" }]), okPage([{ id: "d3" }])],
    });

    const rows = await client.selectAll({
      table: "datasets",
      accessToken: "access-token",
    });

    expect(rows).toEqual([{ id: "d1" }, { id: "d2" }, { id: "d3" }]);
    expect(queries).toEqual([
      { table: "datasets", selectColumns: "*", range: { from: 0, to: 1 } },
      { table: "datasets", selectColumns: "*", range: { from: 2, to: 3 } },
    ]);
  });

  it.each([
    { label: "missing id", row: {} },
    { label: "empty id", row: { id: "" } },
    { label: "non-string id", row: { id: 123 } },
  ])("rejects keyset pages containing a $label", async ({ row }) => {
    const { client } = makeRestClient({ pages: [okPage([row])] });

    await expect(
      client.selectAll({
        table: "datasets__geocoded_addresses",
        accessToken: "access-token",
      }),
    ).rejects.toThrow("missing a string id");
  });

  it("rejects keyset pages that repeat or fail to advance past the previous boundary id", async () => {
    const { client } = makeRestClient({
      pages: [
        okPage([
          { id: "0001", address_text: "221B Baker Street" },
          { id: "0002", address_text: "10 Example Lane" },
        ]),
        okPage([
          { id: "0002", address_text: "10 Example Lane" },
          { id: "0003", address_text: "30 Mock Road" },
        ]),
      ],
    });

    await expect(
      client.selectAll({
        table: "datasets__geocoded_addresses",
        accessToken: "access-token",
      }),
    ).rejects.toThrow("duplicate or non-advancing id boundary");
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 1_001])(
    "rejects out-of-range or non-integer pageSize %s",
    (pageSize) => {
      expect(() => {
        return makeRestClient({ pageSize });
      }).toThrow("pageSize must be an integer between 1 and 1000");
    },
  );

  it.each([1, 1_000])(
    "accepts boundary pageSize %s as the query limit",
    async (pageSize) => {
      const { client, queries } = makeRestClient({
        pages: [okPage([])],
        pageSize,
      });

      expect(
        await client.selectAll({
          table: "datasets__geocoded_addresses",
          accessToken: "access-token",
        }),
      ).toEqual([]);
      expect(queries[0]?.limit).toBe(pageSize);
    },
  );

  it.each(LOCATION_TABLES)(
    "throws identical fixed text omitting unvetted Supabase error fields for %s",
    async (table) => {
      const errorA = {
        message: "221B Dummy Street",
        details: "dummy-detail-alpha",
        hint: "dummy-hint-alpha",
        code: "unvetted_alpha",
      };
      const errorB = {
        message: "999 Other Road",
        details: "dummy-detail-beta",
        hint: "dummy-hint-beta",
        code: "pgrst301",
      };
      const a = await captureKeysetError({ table, error: errorA });
      const b = await captureKeysetError({ table, error: errorB });

      expect(a.isError).toBe(true);
      expect(b.isError).toBe(true);
      expect(a.message).toBe(
        `Supabase selectAll ${table} failed (keyset page 0)`,
      );
      expect(b.message).toBe(a.message);
      const output = [a.message, a.logged, b.message, b.logged].join("\n");
      [...Object.values(errorA), ...Object.values(errorB)].forEach((marker) => {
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
      const result = await captureKeysetError({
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
      const firstEmpty = makeRestClient({ pages: [okPage([])] });
      expect(
        await firstEmpty.client.selectAll({
          table,
          accessToken: "access-token",
        }),
      ).toEqual([]);
      const laterEmpty = makeRestClient({
        pages: [okPage([{ id: "0001" }, { id: "0002" }]), okPage([])],
      });
      expect(
        await laterEmpty.client.selectAll({
          table,
          accessToken: "access-token",
        }),
      ).toEqual([{ id: "0001" }, { id: "0002" }]);
    },
  );

  it.each(
    LOCATION_TABLES.flatMap((table) => {
      return [
        {
          table,
          label: "null first page",
          pages: [okPage(null)],
          expectedPage: 0,
        },
        {
          table,
          label: "null later page after a full page",
          pages: [okPage([{ id: "0001" }, { id: "0002" }]), okPage(null)],
          expectedPage: 1,
        },
        {
          table,
          label: "non-array data",
          pages: [okPage({ id: "0001" })],
          expectedPage: 0,
        },
      ];
    }),
  )("rejects $label for $table", async ({ table, pages, expectedPage }) => {
    const { client } = makeRestClient({ pages });
    await expect(
      client.selectAll({ table, accessToken: "access-token" }),
    ).rejects.toThrow(
      `Supabase selectAll ${table} failed (keyset page ${expectedPage}): expected array response`,
    );
  });
});
