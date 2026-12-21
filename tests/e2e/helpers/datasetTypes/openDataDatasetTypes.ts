import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { buildParquetCachePartPaths } from "$/connectors/open-data/buildParquetCachePartPath/buildParquetCachePartPath";
import { withDuckDb } from "../../../integration/queries/executedDuckDb";
import { signInWithEmailPassword } from "../auth";
import { deleteDatasetFixture } from "../deleteDatasetFixture";
import {
  makeDatasetPageUrlPatternFromWorkspaceSlug,
  parseDatasetIdFromDataManagerUrl,
} from "../manualUploadCloudSyncFlow";
import { refreshCatalogFacetCounts } from "../refreshCatalogFacetCounts";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "../supabaseAdminClient";
import { LONG_WAIT } from "../timeouts";
import type { SavedDataset } from "../saveCloudOnlyDataset";
import type { Adapter } from "./DatasetTypeRegistry";
import type { Page } from "@playwright/test";

async function _parquetBytes(): Promise<Uint8Array> {
  const directory = await mkdtemp(join(tmpdir(), "typed-odc-"));
  const path = join(directory, "part.parquet");
  try {
    await withDuckDb(async (connection) => {
      await connection.run(`COPY (
        SELECT region::VARCHAR AS region, cases::BIGINT AS cases,
          reported_on::DATE AS reported_on, rate::DOUBLE AS rate,
          observed_at::TIMESTAMP AS observed_at
        FROM (VALUES ('Coast',120,'2026-01-05',1.25,'2026-01-05 06:00:00'),
          ('Highlands',450,'2026-02-14',2.75,'2026-02-14 13:30:00'),
          ('Lakeside',275,'2026-03-30',4.25,'2026-03-30 18:00:00'))
        AS rows(region,cases,reported_on,rate,observed_at)
      ) TO '${path}' (FORMAT PARQUET)`);
    });
    return await readFile(path);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const COLUMNS = [
  ["region", "VARCHAR"],
  ["cases", "BIGINT"],
  ["reported_on", "DATE"],
  ["rate", "DOUBLE"],
  ["observed_at", "TIMESTAMP"],
] as const;

type Admin = ReturnType<typeof createSupabaseAdminClient>;
type SeedListingOptions = {
  admin: Admin;
  listingId: string;
  datasetName: string;
  folderPath: string;
  partPath: string;
  bytes: Uint8Array;
};
async function _seedRelationColumns({
  admin,
  listingId,
}: Pick<SeedListingOptions, "admin" | "listingId">): Promise<void> {
  await admin
    .from("data_catalog_listings__relation_columns")
    .insert(
      COLUMNS.map(([name, type], index) => {
        return {
          catalog_listing_id: listingId,
          column_name: name,
          display_order: index,
          original_data_type: type,
          cast_data_type: type,
        };
      }),
    )
    .throwOnError();
}

async function _seedListing({
  admin,
  listingId,
  datasetName,
  folderPath,
  partPath,
  bytes,
}: SeedListingOptions): Promise<void> {
  const upload = await admin.storage.from("opendata").upload(partPath, bytes, {
    contentType: "application/vnd.apache.parquet",
  });
  expect(upload.error).toBeNull();
  await admin
    .from("data_catalog_listings")
    .insert({
      id: listingId,
      access_kind: "api_resource",
      display_name: datasetName,
      organization1_name: "E2E Types",
      pipeline_name: "e2e-dataset-types",
      pipeline_run_id: "e2e-run",
      api_service: "ckan",
      api_base_url: "https://e2e-typed-source.invalid",
      external_dataset_id: listingId,
      api_resource_id: listingId,
      api_resource_format: "PARQUET",
      date_column_type_last_verified: new Date().toISOString(),
      parquet_cache_status: "ready",
      parquet_cache_folder_path: folderPath,
      parquet_cache_part_count: 1,
      parquet_cache_source_version: "e2e-version",
      parquet_cache_built_at: new Date().toISOString(),
      parquet_cache_row_count: 3,
      parquet_cache_byte_size: bytes.byteLength,
    })
    .throwOnError();
  await _seedRelationColumns({ admin, listingId });
  await refreshCatalogFacetCounts(admin);
}
async function _addListing({
  page,
  workspaceSlug,
  datasetName,
}: {
  page: Page;
  workspaceSlug: string;
  datasetName: string;
}): Promise<SavedDataset> {
  await page.getByRole("link", { name: "Data Sources" }).click();
  await page.getByRole("button", { name: "Add new dataset" }).click();
  await page.getByRole("tab", { name: "Open data" }).click();
  await page
    .getByRole("textbox", { name: "Search open data" })
    .fill(datasetName, { timeout: LONG_WAIT });
  await page
    .getByRole("region", { name: "Results" })
    .getByRole("listbox", { name: "Open datasets" })
    .getByRole("option", { name: new RegExp(datasetName) })
    .click();
  await page.getByRole("button", { name: "Add dataset to workspace" }).click();
  await expect(page.getByText("Dataset added")).toBeVisible({
    timeout: LONG_WAIT,
  });
  await page.getByRole("link", { name: datasetName, exact: true }).click();
  await expect(page).toHaveURL(
    makeDatasetPageUrlPatternFromWorkspaceSlug(workspaceSlug),
    { timeout: LONG_WAIT },
  );
  const datasetId = parseDatasetIdFromDataManagerUrl({
    url: page.url(),
    workspaceSlug,
  });
  expect(datasetId).toBeDefined();
  return { datasetId: datasetId!, datasetName };
}
async function _deleteListing({
  admin,
  workspaceId,
  listingId,
  partPath,
}: {
  admin: Admin;
  workspaceId: string;
  listingId: string;
  partPath: string;
}): Promise<void> {
  const { data } = await admin
    .from("datasets__open_data")
    .select("dataset_id")
    .eq("catalog_listing_id", listingId)
    .throwOnError();
  for (const row of data) {
    await deleteDatasetFixture({
      admin,
      workspaceId,
      datasetId: row.dataset_id,
    });
  }
  await admin
    .from("data_catalog_listings")
    .delete()
    .eq("id", listingId)
    .throwOnError();
  const removed = await admin.storage.from("opendata").remove([partPath]);
  expect(removed.error).toBeNull();
  await refreshCatalogFacetCounts(admin);
}

/** Adds a ready catalog copy through the UI and checks the saved dataset. */
export const openDataDatasetTypes: Adapter = async ({
  page,
  e2eWorkerDb,
  check,
}) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: workspaceSlug,
  });
  const listingId = crypto.randomUUID();
  const datasetName = `typedopen${listingId.replaceAll("-", "")}`;
  const folderPath = `catalog-cache/${listingId}/${crypto.randomUUID()}`;
  const [partPath] = buildParquetCachePartPaths({ folderPath, partCount: 1 });
  const bytes = await _parquetBytes();
  try {
    await _seedListing({
      admin,
      listingId,
      datasetName,
      folderPath,
      partPath: partPath!,
      bytes,
    });
    await signInWithEmailPassword(page, { ...primaryUser, workspaceSlug });
    const dataset = await _addListing({ page, workspaceSlug, datasetName });
    await check(dataset, admin);
  } finally {
    await _deleteListing({
      admin,
      workspaceId,
      listingId,
      partPath: partPath!,
    });
  }
};
