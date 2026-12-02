import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";
import { buildParquetCachePartPaths } from "$/connectors/open-data/buildParquetCachePartPath/buildParquetCachePartPath";
import type { Json } from "$/types/database.types";
import type { createSupabaseAdminClient } from "./supabaseAdminClient";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

/** One column of a seeded listing, as its relation column records it. */
export type SeedOdcRecommendedColumn = Readonly<{
  name: string;
  dataType: "BIGINT" | "VARCHAR";
}>;

/** A listing to seed, with the rows of its ready Parquet copy. */
export type SeedOdcRecommendedListing = Readonly<{
  displayName: string;
  externalDatasetId: string;
  apiResourceId: string;
  columns: readonly SeedOdcRecommendedColumn[];
  /** A `SELECT` whose columns match `columns`, in order. */
  rowsSql: string;
  numRows: number;
  /** The listing's `companion_listings`, as the pipeline writes it. */
  companionListings: Json[];
}>;

/**
 * The pipeline the seeded listings are filed under. Only this spec uses it,
 * so cleaning up by it removes this spec's rows and nothing else, including
 * rows a killed earlier run left behind.
 */
const E2E_PIPELINE_NAME = "e2e-odc-recommended-listings";

/**
 * A made-up drive. Real GHO listings may be written to the same database
 * while this runs, and they live under the real host, so the two never
 * resolve to each other. The host is unreachable on purpose: the edge
 * function's freshness check then fails, and a failed check serves the copy
 * as current, so nothing here reaches a real source.
 */
const E2E_API_BASE_URL = "https://e2e-gho-fixture.invalid/api";

/** A made-up word in both seeded listings' names and in no real one. */
const ODC_RECOMMENDED_SEARCH_WORD = "quellbrook";

/** The public bucket the pipeline server writes Parquet copies to. */
const OPEN_DATA_BUCKET = "opendata";

/** Row count seeded for the indicator fixture listing. */
const ODC_RECOMMENDED_INDICATOR_ROW_COUNT = 4;

/**
 * Lookup dimension listing (`DIMENSION/COUNTRY`) recommended alongside the
 * indicator listing so users can decode its `SpatialDim` country codes.
 */
const ODC_RECOMMENDED_DIMENSION_LISTING: SeedOdcRecommendedListing = {
  displayName: "Quellbrook country codes",
  externalDatasetId: "DIMENSION/COUNTRY",
  apiResourceId: "DIMENSION/COUNTRY/DimensionValues",
  columns: [
    { name: "Code", dataType: "VARCHAR" },
    { name: "Title", dataType: "VARCHAR" },
    { name: "Dimension", dataType: "VARCHAR" },
    { name: "ParentDimension", dataType: "VARCHAR" },
    { name: "ParentCode", dataType: "VARCHAR" },
    { name: "ParentTitle", dataType: "VARCHAR" },
  ],
  rowsSql: `SELECT * FROM (VALUES
    ('SDN', 'Sudan', 'COUNTRY', 'WHOREGION', 'EMR', 'Eastern Mediterranean'),
    ('KEN', 'Kenya', 'COUNTRY', 'WHOREGION', 'AFR', 'Africa'),
    ('PER', 'Peru', 'COUNTRY', 'WHOREGION', 'AMR', 'Americas')
  ) AS dimension_values(
    Code, Title, Dimension, ParentDimension, ParentCode, ParentTitle
  )`,
  numRows: 3,
  companionListings: [],
};

/**
 * Active indicator listing (`WHS3_62`) that declares
 * `ODC_RECOMMENDED_DIMENSION_LISTING` as a lookup companion to drive the
 * recommended-listing flow.
 */
const ODC_RECOMMENDED_INDICATOR_LISTING: SeedOdcRecommendedListing = {
  displayName: "Quellbrook measles cases",
  externalDatasetId: "WHS3_62",
  apiResourceId: "WHS3_62",
  columns: [
    { name: "Id", dataType: "BIGINT" },
    { name: "SpatialDimType", dataType: "VARCHAR" },
    { name: "SpatialDim", dataType: "VARCHAR" },
    { name: "TimeDim", dataType: "BIGINT" },
    { name: "NumericValue", dataType: "BIGINT" },
  ],
  rowsSql: `SELECT * FROM (VALUES
    (1::BIGINT, 'COUNTRY', 'SDN', 2023::BIGINT, 120::BIGINT),
    (2::BIGINT, 'COUNTRY', 'SDN', 2024::BIGINT, 340::BIGINT),
    (3::BIGINT, 'COUNTRY', 'KEN', 2024::BIGINT, 75::BIGINT),
    (4::BIGINT, 'COUNTRY', 'PER', 2024::BIGINT, 2::BIGINT)
  ) AS indicator_values(Id, SpatialDimType, SpatialDim, TimeDim, NumericValue)`,
  numRows: ODC_RECOMMENDED_INDICATOR_ROW_COUNT,
  companionListings: [
    {
      kind: "lookup",
      externalDatasetId: ODC_RECOMMENDED_DIMENSION_LISTING.externalDatasetId,
      apiResourceId: ODC_RECOMMENDED_DIMENSION_LISTING.apiResourceId,
      joinOn: [
        { column: "SpatialDimType", companionColumn: "Dimension" },
        { column: "SpatialDim", companionColumn: "Code" },
      ],
    },
  ],
};

/** Writes a listing's copy as one Parquet part with DuckDB. */
async function _buildCopyPart(rowsSql: string): Promise<Uint8Array> {
  const directory = await mkdtemp(join(tmpdir(), "e2e-odc-recommended-"));
  const instance = await DuckDBInstance.create(":memory:");
  const connection = await instance.connect();
  try {
    const partPath = join(directory, "part-0.parquet");
    await connection.run(`COPY (${rowsSql}) TO '${partPath}' (FORMAT parquet)`);
    return await readFile(partPath);
  } finally {
    connection.closeSync();
    instance.closeSync();
    await rm(directory, { recursive: true, force: true });
  }
}

/** Removes every object in one `opendata` folder. */
async function _removeCopyFolder(
  options: Readonly<{ admin: AdminClient; folderPath: string }>,
): Promise<void> {
  const { admin, folderPath } = options;
  const { data: objects, error: listError } = await admin.storage
    .from(OPEN_DATA_BUCKET)
    .list(folderPath);
  if (listError) {
    throw new Error(`e2e copy list: ${listError.message}`);
  }
  if (objects.length === 0) {
    return;
  }
  const { error: removeError } = await admin.storage
    .from(OPEN_DATA_BUCKET)
    .remove(
      objects.map((object) => {
        return `${folderPath}/${object.name}`;
      }),
    );
  if (removeError) {
    throw new Error(`e2e copy remove: ${removeError.message}`);
  }
}

/** Deletes the datasets any workspace added from the given listings. */
async function _deleteDatasetsAddedFrom(
  options: Readonly<{ admin: AdminClient; listingIds: readonly string[] }>,
): Promise<void> {
  const { admin, listingIds } = options;
  const { data: sources, error: sourcesError } = await admin
    .from("datasets__open_data")
    .select("dataset_id")
    .in("catalog_listing_id", [...listingIds]);
  if (sourcesError) {
    throw new Error(`e2e open-data source read: ${sourcesError.message}`);
  }
  if (sources.length === 0) {
    return;
  }
  const { error: datasetsError } = await admin
    .from("datasets")
    .delete()
    .in(
      "id",
      sources.map((source) => {
        return source.dataset_id;
      }),
    );
  if (datasetsError) {
    throw new Error(`e2e dataset delete: ${datasetsError.message}`);
  }
}

/**
 * Deletes everything this spec seeds or creates: the datasets added from its
 * listings, the listings' copies in Storage, and the listings, whose relation
 * columns go with them. Deleting a listing deletes its open-data source rows
 * but not the datasets they belong to, so the datasets go first.
 */
async function _deleteOdcRecommendedFixtures(
  admin: AdminClient,
): Promise<void> {
  const { data: listings, error: listingsError } = await admin
    .from("data_catalog_listings")
    .select("id, parquet_cache_folder_path")
    .eq("pipeline_name", E2E_PIPELINE_NAME);
  if (listingsError) {
    throw new Error(`e2e listing read: ${listingsError.message}`);
  }
  if (listings.length === 0) {
    return;
  }
  const listingIds = listings.map((listing) => {
    return listing.id;
  });
  await _deleteDatasetsAddedFrom({ admin, listingIds });
  for (const listing of listings) {
    if (listing.parquet_cache_folder_path !== null) {
      await _removeCopyFolder({
        admin,
        folderPath: listing.parquet_cache_folder_path,
      });
    }
  }
  const { error: deleteError } = await admin
    .from("data_catalog_listings")
    .delete()
    .in("id", listingIds);
  if (deleteError) {
    throw new Error(`e2e listing delete: ${deleteError.message}`);
  }
}

/** Uploads a listing's one-part copy and returns the folder it is in. */
async function _uploadCopy(
  options: Readonly<{
    admin: AdminClient;
    listingId: string;
    part: Uint8Array;
  }>,
): Promise<string> {
  const folderPath = `catalog-cache/${options.listingId}/${crypto.randomUUID()}`;
  const [partPath] = buildParquetCachePartPaths({ folderPath, partCount: 1 });
  const { error } = await options.admin.storage
    .from(OPEN_DATA_BUCKET)
    .upload(partPath!, options.part, {
      contentType: "application/vnd.apache.parquet",
      upsert: true,
    });
  if (error) {
    throw new Error(`e2e copy upload: ${error.message}`);
  }
  return folderPath;
}

/** Inserts a listing's relation columns, in order. */
async function _insertRelationColumns(
  options: Readonly<{
    admin: AdminClient;
    listingId: string;
    columns: readonly SeedOdcRecommendedColumn[];
  }>,
): Promise<void> {
  const { error } = await options.admin
    .from("data_catalog_listings__relation_columns")
    .insert(
      options.columns.map((column, columnIndex) => {
        return {
          catalog_listing_id: options.listingId,
          column_name: column.name,
          display_order: columnIndex,
          original_data_type: column.dataType,
          cast_data_type: column.dataType,
        };
      }),
    );
  if (error) {
    throw new Error(`e2e relation columns insert: ${error.message}`);
  }
}

/**
 * Seeds an OData listing in the fixture drive whose copy the pipeline server
 * has already built. The build itself is the pipeline server's work and is
 * tested there. This spec covers what a user does with built copies.
 */
async function _seedOdcRecommendedListing(
  options: Readonly<{
    admin: AdminClient;
    listing: SeedOdcRecommendedListing;
  }>,
): Promise<void> {
  const { admin, listing } = options;
  const listingId = crypto.randomUUID();
  const part = await _buildCopyPart(listing.rowsSql);
  const folderPath = await _uploadCopy({ admin, listingId, part });
  const { error: listingError } = await admin
    .from("data_catalog_listings")
    .insert({
      id: listingId,
      access_kind: "api_resource",
      display_name: listing.displayName,
      organization1_name: "E2E Health Observatory",
      pipeline_name: E2E_PIPELINE_NAME,
      pipeline_run_id: "e2e-run",
      api_service: "odata",
      api_base_url: E2E_API_BASE_URL,
      external_dataset_id: listing.externalDatasetId,
      api_resource_id: listing.apiResourceId,
      api_resource_format: "ODATA",
      is_workspace_loadable: true,
      companion_listings: listing.companionListings,
      date_column_type_last_verified: new Date().toISOString(),
      parquet_cache_status: "ready",
      parquet_cache_folder_path: folderPath,
      parquet_cache_part_count: 1,
      parquet_cache_source_version: "e2e-version",
      parquet_cache_built_at: new Date().toISOString(),
      parquet_cache_row_count: listing.numRows,
      parquet_cache_byte_size: part.byteLength,
    });
  if (listingError) {
    throw new Error(`e2e listing insert: ${listingError.message}`);
  }
  await _insertRelationColumns({
    admin,
    listingId,
    columns: listing.columns,
  });
}

/**
 * Fixture records and setup/cleanup helpers for the ODC recommended listings
 * E2E spec.
 */
export const OdcRecommendedListingsFixtures = {
  /** A made-up word in both seeded listings' names and in no real one. */
  SEARCH_WORD: ODC_RECOMMENDED_SEARCH_WORD,
  /** Number of rows seeded in the indicator fixture listing. */
  INDICATOR_ROW_COUNT: ODC_RECOMMENDED_INDICATOR_ROW_COUNT,
  /**
   * Lookup dimension listing (`DIMENSION/COUNTRY`) recommended alongside the
   * indicator listing so users can decode its `SpatialDim` country codes.
   */
  DIMENSION_LISTING: ODC_RECOMMENDED_DIMENSION_LISTING,
  /**
   * Active indicator listing (`WHS3_62`) that declares `DIMENSION_LISTING` as
   * a lookup companion to drive the recommended-listing flow.
   */
  INDICATOR_LISTING: ODC_RECOMMENDED_INDICATOR_LISTING,
  /**
   * Deletes everything this spec seeds or creates: datasets added from its
   * listings, Parquet copies in Storage, and the listings themselves.
   */
  deleteFixtures: _deleteOdcRecommendedFixtures,
  /**
   * Seeds an OData listing in the fixture drive whose Parquet copy is already
   * built.
   */
  seedListing: _seedOdcRecommendedListing,
};
