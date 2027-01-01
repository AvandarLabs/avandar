import { where } from "@avandar/utils";
import { GlobalAppConfig } from "$/config/GlobalAppConfig";
import { DataCatalogListingClient } from "@/clients/data-catalog-listings/DataCatalogListingClient";
import { OpenDataDatasetClient } from "@/clients/datasets/source-datasets/OpenDataDatasetClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { SourceVersion } from "$/models/relations/RelationCapabilities/RelationCapabilities.types";
import type { FetchedOpenDataParquetCopy } from "@/lib/openData/fetchOpenDataParquetCopy/fetchOpenDataParquetCopy";

/** Downloaded Parquet bytes and how long they may be served. */
export type FetchedParquet = {
  parquetBlob: Blob;
  sourceVersion: SourceVersion | undefined;
  maxAgeMs?: number;
};

/**
 * How long a stale Parquet copy may be served from the relation cache. Its
 * rebuild is already running, so the next load after this reads the rebuilt
 * copy.
 */
const STALE_COPY_MAX_AGE_MS = 5 * 60_000;

/** The options that read an API-backed catalog listing. */
export type ApiOpenDataOptions = {
  /**
   * Reads an API-backed catalog listing's Parquet copy, waiting while it
   * builds. Injected so a test drives the branch without a network.
   */
  fetchApiOpenDataParquetCopy?: (
    catalogListingId: DataCatalogListing.Id,
  ) => Promise<FetchedOpenDataParquetCopy>;

  /**
   * Merges a copy's parts, in row order, into one Parquet blob. Bound to the
   * caller's DuckDB lease so acquisition does not race the outer query.
   */
  mergeParquetParts?: (partBlobs: readonly Blob[]) => Promise<Blob>;
};

/**
 * Downloads a pipeline-produced `open_data` dataset from the Parquet URL its
 * catalog listing names. The catalog listing read is deliberately uncached,
 * as it is today.
 */
async function _downloadPipelineOpenDataParquet(options: {
  dataset: Readonly<Dataset.T>;
  catalogListing:
    | Readonly<{
        canonicalUrls?: readonly string[];
      }>
    | null
    | undefined;
}): Promise<FetchedParquet> {
  const { dataset, catalogListing } = options;
  const parquetUrl = catalogListing?.canonicalUrls?.find((url) => {
    return url.toLowerCase().endsWith(".parquet");
  });
  if (!parquetUrl) {
    throw new Error(`No Parquet URL in catalog for dataset '${dataset.name}'`);
  }
  const response = await fetch(parquetUrl);
  if (!response.ok) {
    throw new Error(
      `Open data Parquet download failed: ${response.statusText}`,
    );
  }
  return { parquetBlob: await response.blob(), sourceVersion: undefined };
}

/** One Parquet blob holding every part of a copy, in row order. */
async function _mergeCopyParts(
  options: Readonly<{
    catalogListingId: DataCatalogListing.Id;
    copy: FetchedOpenDataParquetCopy;
    mergeParquetParts?: ApiOpenDataOptions["mergeParquetParts"];
  }>,
): Promise<Blob> {
  const [firstPart, ...otherParts] = options.copy.partBlobs;
  if (firstPart !== undefined && otherParts.length === 0) {
    return firstPart;
  }
  if (!options.mergeParquetParts) {
    throw new Error(
      `No Parquet merge for catalog listing '${options.catalogListingId}'`,
    );
  }
  return await options.mergeParquetParts(options.copy.partBlobs);
}

/** Reads an API-backed catalog listing from its Parquet copy. */
async function _downloadApiOpenData(
  options: Readonly<
    ApiOpenDataOptions & {
      catalogListingId: DataCatalogListing.Id;
      datasetId: Dataset.Id;
    }
  >,
): Promise<FetchedParquet> {
  const { catalogListingId, fetchApiOpenDataParquetCopy } = options;
  if (!fetchApiOpenDataParquetCopy) {
    throw new Error(
      `No Parquet copy fetch for catalog listing '${catalogListingId}'`,
    );
  }
  const copy = await LocationReadScope.runRefusableRead({
    datasetIds: [options.datasetId],
    read: () => {
      return fetchApiOpenDataParquetCopy(catalogListingId);
    },
  });
  return {
    parquetBlob: await _mergeCopyParts({ ...options, copy }),
    sourceVersion: copy.sourceVersion,
    maxAgeMs: copy.isStale
      ? STALE_COPY_MAX_AGE_MS
      : GlobalAppConfig.timing.openDataCopyMaxAgeMs,
  };
}

/**
 * Downloads an `open_data` dataset: pipeline Parquet from its catalog URL, or
 * an API-backed listing from its Parquet copy.
 */
export async function downloadOpenDataParquet(options: {
  dataset: Readonly<Dataset.T>;
  apiOptions: Readonly<ApiOpenDataOptions>;
}): Promise<FetchedParquet> {
  const { dataset, apiOptions } = options;
  const sourceDatasets = await LocationReadScope.runRefusableRead({
    datasetIds: [dataset.id],
    read: () => {
      return OpenDataDatasetClient.withCache(AvaQueryClient)
        .withEnsureQueryData()
        .getAll(where("dataset_id", "in", [dataset.id]));
    },
  });
  const sourceDataset = sourceDatasets[0];
  if (!sourceDataset) {
    throw new Error(
      `No open data source record for dataset '${dataset.id}' (${dataset.name})`,
    );
  }
  const catalogListing = await LocationReadScope.runRefusableRead({
    datasetIds: [dataset.id],
    read: () => {
      return DataCatalogListingClient.getOne(
        where("id", "eq", sourceDataset.catalogListingId),
      );
    },
  });
  if (catalogListing?.accessKind === "api_resource") {
    return await _downloadApiOpenData({
      catalogListingId: catalogListing.id,
      datasetId: dataset.id,
      ...apiOptions,
    });
  }
  return await _downloadPipelineOpenDataParquet({ dataset, catalogListing });
}
