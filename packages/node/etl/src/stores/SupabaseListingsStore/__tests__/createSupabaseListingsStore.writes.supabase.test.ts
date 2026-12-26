import {
  buildApiRow,
  buildColumn,
  buildParquetRow,
  buildResourceRows,
  countFixtureRows,
  LISTINGS_TABLE,
  listingsStore,
  readColumnNames,
  registerFixtureCleanupHooks,
  supabaseClient,
  upsertFixtureRows,
} from "@etl/stores/SupabaseListingsStore/__tests__/createSupabaseListingsStore.fixtures";
import { describe, expect, it } from "vitest";

registerFixtureCleanupHooks();

describe("createSupabaseListingsStore (writes and columns)", () => {
  it("upserts an API relation onto one row by its conflict key", async () => {
    const [firstId] = await upsertFixtureRows([buildApiRow()]);
    const [secondId] = await upsertFixtureRows([
      buildApiRow({ display_name: "Renamed" }),
    ]);
    const [stored] = await listingsStore.readRowsMatching([buildApiRow()]);

    expect([await countFixtureRows(), secondId, stored?.display_name]).toEqual([
      1,
      firstId,
      "Renamed",
    ]);
  });

  it("upserts a Parquet relation onto one row by its conflict key", async () => {
    await upsertFixtureRows([buildParquetRow()]);
    await upsertFixtureRows([buildParquetRow({ display_name: "Renamed" })]);

    expect(await countFixtureRows()).toBe(1);
  });

  it("rejects a batch that repeats a listing key and writes none of its rows", async () => {
    const rows = [
      buildApiRow({ external_dataset_id: "etl-fixture-other-dataset" }),
      buildApiRow(),
      buildApiRow({ display_name: "Renamed" }),
    ];

    await expect(upsertFixtureRows(rows)).rejects.toThrow(
      'Listing "Renamed" appears twice in one call',
    );
    expect(await countFixtureRows()).toBe(0);
  });

  it("writes both listing kinds in one call", async () => {
    await upsertFixtureRows([buildApiRow(), buildParquetRow()]);

    expect(await countFixtureRows()).toBe(2);
  });

  it("names the database error code and keeps its error as the cause", async () => {
    await expect(
      upsertFixtureRows([
        buildApiRow(),
        buildApiRow({ display_name: "Renamed" }),
      ]),
    ).rejects.toMatchObject({
      message: expect.stringContaining("code P0001"),
      cause: { code: "P0001" },
    });
  });

  it("stores a listing with every one of its columns", async () => {
    const [storedId] = await listingsStore.upsertListingsWithColumns([
      {
        row: buildApiRow(),
        columns: [buildColumn("a", 0), buildColumn("b", 1)],
      },
    ]);

    expect(await readColumnNames(storedId ?? "")).toEqual(["a", "b"]);
  });

  it("stores an entry with no columns, with an empty column set", async () => {
    const [storedId] = await listingsStore.upsertListingsWithColumns([
      { row: buildApiRow(), columns: [] },
    ]);

    expect([
      await countFixtureRows(),
      await readColumnNames(storedId ?? ""),
    ]).toEqual([1, []]);
  });

  it("keeps a stored listing's columns when a later entry in the call fails", async () => {
    const [storedId] = await listingsStore.upsertListingsWithColumns([
      { row: buildApiRow(), columns: [buildColumn("old")] },
    ]);

    await expect(
      listingsStore.upsertListingsWithColumns([
        {
          row: buildApiRow({ display_name: "Renamed" }),
          columns: [buildColumn("new")],
        },
        {
          row: buildApiRow({ display_name: "Again" }),
          columns: [buildColumn("new")],
        },
      ]),
    ).rejects.toThrow("appears twice in one call");
    expect(await readColumnNames(storedId ?? "")).toEqual(["old"]);
  });

  it("refuses more listings than PostgREST returns in one response", async () => {
    await expect(
      upsertFixtureRows(
        buildResourceRows({ datasetId: "etl-fixture-dataset", count: 1001 }),
      ),
    ).rejects.toThrow("at most 1000 listings per call");
    expect(await countFixtureRows()).toBe(0);
  });

  it("writes only contract columns when a row carries other properties", async () => {
    const rowWithCacheColumn = {
      ...buildApiRow(),
      parquet_cache_failure_code: "etl-fixture-stray",
    };

    const [storedId] = await upsertFixtureRows([rowWithCacheColumn]);

    const { data } = await supabaseClient
      .from(LISTINGS_TABLE)
      .select("parquet_cache_failure_code")
      .eq("id", storedId ?? "")
      .single();
    expect(data).toEqual({ parquet_cache_failure_code: null });
  });

  it("keeps verified columns when an unverified rewrite has the same columns fingerprint", async () => {
    const metadata = { relation_columns_sha256: "fp-1" };
    const [storedId] = await listingsStore.upsertListingsWithColumns([
      {
        row: buildApiRow({
          metadata,
          date_column_type_last_verified: "2026-10-20T00:00:00.000Z",
        }),
        columns: [buildColumn("verified")],
      },
    ]);

    await listingsStore.upsertListingsWithColumns([
      {
        row: buildApiRow({ metadata, display_name: "Renamed" }),
        columns: [buildColumn("piped")],
      },
    ]);
    const [rewritten] = await listingsStore.readRowsMatching([buildApiRow()]);

    expect([
      rewritten?.display_name,
      Date.parse(rewritten?.date_column_type_last_verified ?? ""),
      await readColumnNames(storedId ?? ""),
    ]).toEqual([
      "Renamed",
      Date.parse("2026-10-20T00:00:00.000Z"),
      ["verified"],
    ]);
  });

  it("replaces a listing's relation columns as a whole", async () => {
    await listingsStore.upsertListingsWithColumns([
      {
        row: buildApiRow(),
        columns: [buildColumn("a", 0), buildColumn("b", 1)],
      },
    ]);
    const [storedId] = await listingsStore.upsertListingsWithColumns([
      { row: buildApiRow(), columns: [buildColumn("c", 0)] },
    ]);

    expect(await readColumnNames(storedId ?? "")).toEqual(["c"]);
  });

  it("leaves an existing row's Parquet copy columns untouched", async () => {
    const [storedId] = await upsertFixtureRows([buildApiRow()]);
    await supabaseClient
      .from(LISTINGS_TABLE)
      .update({
        parquet_cache_status: "ready",
        parquet_cache_folder_path: "etl-fixture/copy",
        parquet_cache_part_count: 1,
        parquet_cache_source_version: "v1",
        parquet_cache_built_at: "2026-10-20T00:00:00.000Z",
        parquet_cache_row_count: 10,
        parquet_cache_byte_size: 1024,
      })
      .eq("id", storedId ?? "");

    await upsertFixtureRows([buildApiRow({ display_name: "Renamed" })]);

    const { data } = await supabaseClient
      .from(LISTINGS_TABLE)
      .select("parquet_cache_folder_path")
      .eq("id", storedId ?? "")
      .single();
    expect(data).toEqual({ parquet_cache_folder_path: "etl-fixture/copy" });
  });
});
