/** Stored rows the refused source read tests answer requests with. */

import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  makeDatasetRow,
  ROW_TIMESTAMP,
} from "@/clients/qetl/QueryMediator/__tests__/refusedHttpReads.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

const COLUMN_ID = "33333333-3333-4333-8333-333333333341";
/** A listing read through its source's API, so its rows are a built copy. */
const CATALOG_LISTING_ROW = {
  id: "55555555-5555-4555-8555-555555555552",
  created_at: ROW_TIMESTAMP,
  updated_at: ROW_TIMESTAMP,
  date_of_last_sync: null,
  date_of_last_update: null,
  coverage_start_date: null,
  coverage_end_date: null,
  parquet_file_name: null,
  display_name: "Open data listing",
  pipeline_name: null,
  pipeline_run_id: null,
  organization1_name: "City",
  external_service_name: null,
  external_dataset_id: null,
  source_url: null,
  canonical_urls: null,
  license: null,
  update_frequency: null,
  description: null,
  notes: null,
  metadata: null,
  access_kind: "api_resource",
  api_service: "socrata",
  api_base_url: null,
  api_resource_id: null,
  api_resource_format: null,
  pipeline_scope_keys: [],
  date_column_type_last_verified: null,
  is_invalid: false,
  invalid_dataset_reason: null,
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
  parquet_cache_status: null,
  parquet_cache_build_id: null,
  parquet_cache_build_started_at: null,
  parquet_cache_failure_code: null,
  parquet_cache_folder_path: null,
  parquet_cache_part_count: null,
  parquet_cache_source_version: null,
  parquet_cache_built_at: null,
  parquet_cache_row_count: null,
  parquet_cache_byte_size: null,
  parquet_cache_checked_at: null,
  parquet_cache_checked_source_version: null,
  companion_listings: [],
  api_freshness_probe: null,
  search_vector: null,
} as const;

/** The rows each table answers with. */
export const ROWS_BY_TABLE = {
  /** The dataset itself. */
  datasets: [makeDatasetRow()],
  /** Its open data source record. */
  datasets__open_data: [
    {
      id: "55555555-5555-4555-8555-555555555551",
      dataset_id: LOCATED_DATASET_ID,
      workspace_id: LOCATED_WORKSPACE_ID,
      catalog_listing_id: CATALOG_LISTING_ROW.id,
      created_at: ROW_TIMESTAMP,
      updated_at: ROW_TIMESTAMP,
    },
  ],
  /** The catalog listing it reads. */
  data_catalog_listings: [CATALOG_LISTING_ROW],
  /** One converted column. */
  dataset_columns__dictionary_bindings: [
    {
      id: "44444444-4444-4444-8444-444444444441",
      dataset_id: LOCATED_DATASET_ID,
      dataset_column_id: COLUMN_ID,
      workspace_id: LOCATED_WORKSPACE_ID,
      dictionary_id: "44444444-4444-4444-8444-444444444442",
      code_list_id: "44444444-4444-4444-8444-444444444443",
      entry_id: null,
      applied_dictionary_version: 1,
      direction: "decode",
      keeps_original: false,
      mode: "convert",
      pinned_is_ordered: null,
      pinned_pairs: null,
      replaced_data_type: null,
      value_overrides: [],
      created_at: ROW_TIMESTAMP,
      updated_at: ROW_TIMESTAMP,
    },
  ],
} as const;

/** A dashboard with one chart over the located dataset. */
export const DASHBOARD = createPartialDoubleForTest<Dashboard.T>({
  workspaceId: LOCATED_WORKSPACE_ID,
  config: createPartialDoubleForTest<Dashboard.T["config"]>({
    root: {},
    content: [
      {
        type: "DataViz",
        props: {
          id: "tile",
          nlQuery: { rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"` },
        },
      },
    ],
  }),
});
