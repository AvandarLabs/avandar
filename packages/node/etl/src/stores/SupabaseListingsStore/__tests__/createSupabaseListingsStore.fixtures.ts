import { randomUUID } from "node:crypto";
import { createSupabaseListingsStore } from "@etl/stores/SupabaseListingsStore/createSupabaseListingsStore";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeAll, expect } from "vitest";
import type {
  ListingRowValues,
  ListingsStore,
  RelationColumnRow,
} from "@etl/stores/EtlStores.types";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Listings table targeted by the Supabase listings-store integration tests. */
export const LISTINGS_TABLE = "data_catalog_listings";

/** Relation columns table paired with {@link LISTINGS_TABLE}. */
export const COLUMNS_TABLE = "data_catalog_listings__relation_columns";

const UPSERT_FUNCTION =
  "rpc_data_catalog_listings__upsert_with_relation_columns";

/** Primary synthetic drive URL isolating rows written by this test suite. */
export const DRIVE = "https://etl-fixture.invalid";

/** Secondary synthetic drive URL for cross-drive key-isolation assertions. */
export const OTHER_DRIVE = "https://etl-fixture-other.invalid";

/** Unique per-run pipeline name isolating this suite's fixture rows. */
export const PIPELINE_NAME = `etl-fixture-${randomUUID()}`;

/** Second unique per-run pipeline name for cross-pipeline isolation tests. */
export const OTHER_PIPELINE_NAME = `etl-fixture-${randomUUID()}`;

/** Service-role Supabase client shared across listings-store test suites. */
export const supabaseClient: SupabaseClient = createClient(
  process.env.SUPABASE_URL ?? "",
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  { auth: { persistSession: false } },
);

/** `SupabaseListingsStore` under test backed by {@link supabaseClient}. */
export const listingsStore: ListingsStore = createSupabaseListingsStore({
  client: supabaseClient,
  listingsTable: LISTINGS_TABLE,
  upsertListingsFunction: UPSERT_FUNCTION,
});

/** Builds an API resource listing row fixture for Supabase store tests. */
export function buildApiRow(
  overrides: Partial<ListingRowValues> = {},
): ListingRowValues {
  return {
    access_kind: "api_resource",
    pipeline_name: PIPELINE_NAME,
    pipeline_run_id: "run-1",
    display_name: "Fixture dataset",
    organization1_name: "Fixture Org",
    external_dataset_id: "etl-fixture-dataset",
    date_of_last_update: "2026-10-01T00:00:00.000Z",
    date_of_last_sync: "2026-10-20T00:00:00.000Z",
    external_service_name: null,
    source_url: null,
    canonical_urls: ["https://etl-fixture.invalid/d/1"],
    license: null,
    update_frequency: null,
    description: null,
    notes: null,
    metadata: { table: { name: "a", row_count: 2 } },
    coverage_start_date: null,
    coverage_end_date: null,
    api_service: "ckan",
    api_base_url: DRIVE,
    api_resource_id: "etl-fixture-resource",
    api_resource_format: "CSV",
    parquet_file_name: null,
    pipeline_scope_keys: ["all"],
    date_column_type_last_verified: null,
    is_workspace_loadable: true,
    source_asset_type: null,
    source_download_url: null,
    organization2_name: null,
    organization3_name: null,
    organization4_name: null,
    domains: null,
    tags: null,
    additional_source_metadata: null,
    drive_id: null,
    companion_listings: [],
    api_freshness_probe: null,
    ...overrides,
  };
}

/** Builds a pipeline Parquet listing row fixture for Supabase store tests. */
export function buildParquetRow(
  overrides: Partial<ListingRowValues> = {},
): ListingRowValues {
  return buildApiRow({
    access_kind: "pipeline_parquet",
    api_service: null,
    api_base_url: null,
    api_resource_id: null,
    api_resource_format: null,
    parquet_file_name: "etl-fixture.parquet",
    ...overrides,
  });
}

/** Builds a relation column fixture row. */
export function buildColumn(name: string, displayOrder = 0): RelationColumnRow {
  return {
    column_name: name,
    display_order: displayOrder,
    original_data_type: "text",
    cast_data_type: "VARCHAR",
  };
}

/** Upserts each row with one relation column, `a`, in one call. */
export function upsertFixtureRows(
  rows: readonly ListingRowValues[],
): Promise<readonly string[]> {
  return listingsStore.upsertListingsWithColumns(
    rows.map((row) => {
      return { row, columns: [buildColumn("a")] };
    }),
  );
}

/** Reads ordered relation column names for one stored listing id. */
export async function readColumnNames(listingId: string): Promise<string[]> {
  const { data, error } = await supabaseClient
    .from(COLUMNS_TABLE)
    .select("column_name")
    .eq("catalog_listing_id", listingId)
    .order("display_order");
  expect(error).toBeNull();
  return (data ?? []).map((column) => {
    return column.column_name;
  });
}

/** Builds `count` distinct resource rows under one dataset id. */
export function buildResourceRows(options: {
  datasetId: string;
  count: number;
}): ListingRowValues[] {
  return Array.from({ length: options.count }, (_, index) => {
    return buildApiRow({
      external_dataset_id: options.datasetId,
      api_resource_id: `etl-fixture-resource-${index}`,
    });
  });
}

/** Returns sorted API resource ids for a list of listing rows. */
export function getSortedResourceIds(
  rows: readonly ListingRowValues[],
): string[] {
  return rows
    .map((row) => {
      return row.api_resource_id ?? "";
    })
    .sort();
}

/** Counts rows currently stored for this suite's fixture pipeline name. */
export async function countFixtureRows(): Promise<number> {
  const { count } = await supabaseClient
    .from(LISTINGS_TABLE)
    .select("id", { count: "exact", head: true })
    .eq("pipeline_name", PIPELINE_NAME);
  return count ?? 0;
}

/** Registers `beforeAll` and `afterEach` cleanup hooks for fixture rows. */
export function registerFixtureCleanupHooks(): void {
  beforeAll(async () => {
    const sweeps = await Promise.all([
      supabaseClient
        .from(LISTINGS_TABLE)
        .delete()
        .like("pipeline_name", "etl-fixture-%"),
      supabaseClient
        .from(LISTINGS_TABLE)
        .delete()
        .in("api_base_url", [DRIVE, OTHER_DRIVE]),
    ]);
    expect(
      sweeps.map(({ error }) => {
        return error;
      }),
    ).toEqual([null, null]);
  });

  afterEach(async () => {
    const { error } = await supabaseClient
      .from(LISTINGS_TABLE)
      .delete()
      .in("pipeline_name", [PIPELINE_NAME, OTHER_PIPELINE_NAME]);
    expect(error).toBeNull();
  });
}
