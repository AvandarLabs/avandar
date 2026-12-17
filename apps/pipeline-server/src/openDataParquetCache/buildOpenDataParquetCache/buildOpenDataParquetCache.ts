import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildParquetCacheFolderPath } from "@pipeline-server/openDataParquetCache/buildParquetCacheFolderPath/buildParquetCacheFolderPath";
import { readFreshnessProbeToken } from "$/connectors/open-data/readFreshnessProbeToken/readFreshnessProbeToken";
import {
  copyCompleteSample,
  copyPages,
  copyWholeFile,
} from "./copyOpenDataSourceHelpers";
import { ParquetCopyError } from "./ParquetCopyError";
import type {
  CopyContext,
  OpenDataParquetCache,
  OpenDataParquetCacheDependencies,
} from "./buildOpenDataParquetCache.types";
import type { ParquetCopyErrorCode } from "./ParquetCopyError";
import type { DownloadableListing, ListingDownload } from "@avandar/etl";

export { ParquetCopyError };
export type {
  OpenDataParquetCache,
  OpenDataParquetCacheDependencies,
  ParquetCopyErrorCode,
};

/**
 * About how large each part grows: under the local Storage upload limit
 * (50 MB), so a part never needs a resumable upload.
 */
const DEFAULT_MAX_PART_BYTES = 32 * 1024 * 1024;

/**
 * Starts the name of every build's temp folder, so a server can find and
 * delete the ones a killed build left behind.
 */
export const PARQUET_COPY_TEMP_PREFIX = "odc-parquet-cache-";

/** The listing a build copies, with the pipeline that wrote it. */
type BuildListing = DownloadableListing & Readonly<{ pipelineName: string }>;

/** The listing's probe token, or `undefined` when it has no probe. */
async function _readProbeToken({
  listing,
  dependencies,
}: Readonly<{
  listing: BuildListing;
  dependencies: OpenDataParquetCacheDependencies;
}>): Promise<string | undefined> {
  if (listing.freshnessProbe === undefined) {
    return undefined;
  }
  return await readFreshnessProbeToken({
    probe: listing.freshnessProbe,
    apiBaseUrl: listing.apiBaseUrl,
    http: dependencies.probeHttp,
  });
}

/**
 * The source version a copy is built from. A listing's probe is what the
 * freshness check compares a copy against, so its token, when the listing
 * has one, wins over the download script's.
 */
async function _readStartingSourceVersion({
  listing,
  download,
  dependencies,
}: Readonly<{
  listing: BuildListing;
  download: ListingDownload;
  dependencies: OpenDataParquetCacheDependencies;
}>): Promise<string> {
  return (
    (await _readProbeToken({ listing, dependencies })) ??
    download.sourceVersion ??
    `built:${new Date().toISOString()}`
  );
}

/**
 * Fails the build when the source moved away from `sourceVersion` while it
 * was copied: by the listing's probe when it has one, or else by a paged
 * download's own freshness token. A whole file with no probe is never
 * re-checked.
 *
 * @throws `ParquetCopyError` `source-changed` when it moved.
 */
async function _assertSourceUnchanged(options: {
  listing: BuildListing;
  download: ListingDownload;
  dependencies: OpenDataParquetCacheDependencies;
  sourceVersion: string;
}): Promise<void> {
  const { listing, download, sourceVersion } = options;
  const isChanged =
    listing.freshnessProbe === undefined
      ? download.paging &&
        (await download.readSourceVersion()) !== sourceVersion
      : (await _readProbeToken({
          listing,
          dependencies: options.dependencies,
        })) !== sourceVersion;
  if (isChanged) {
    throw new ParquetCopyError("source-changed");
  }
}

async function _readDownload({
  listing,
  dependencies,
}: Readonly<{
  listing: BuildListing;
  dependencies: OpenDataParquetCacheDependencies;
}>) {
  const { download: config, script } = await dependencies.loadPipelineDownload(
    listing.pipelineName,
  );
  const pageRows = config.paging ? config.pageRows : undefined;
  const download = await script({ listing, pageRows });
  if (download.paging !== config.paging) {
    throw new Error(
      `Pipeline "${listing.pipelineName}" sets paging: ${config.paging}, but its download script answered with paging: ${download.paging}.`,
    );
  }
  return { download, pageRows: pageRows ?? 0 };
}

type _RunCopyIntoFolderArgs = {
  context: CopyContext;
  listing: BuildListing;
  download: ListingDownload;
  pageRows: number;
  sourceVersion: string;
  completeSampleCsv?: string;
};

async function _runCopyIntoFolder(
  args: Readonly<_RunCopyIntoFolderArgs>,
): Promise<OpenDataParquetCache> {
  const { context, listing, download, pageRows, sourceVersion } = args;
  if (args.completeSampleCsv !== undefined) {
    const parts = await copyCompleteSample({
      context,
      completeSampleCsv: args.completeSampleCsv,
    });
    return { folderPath: context.folderPath, sourceVersion, ...parts };
  }
  const parts = download.paging
    ? await copyPages({ context, download, pageRows })
    : await copyWholeFile({ context, download });
  await _assertSourceUnchanged({
    listing,
    download,
    dependencies: context.dependencies,
    sourceVersion,
  });
  return { folderPath: context.folderPath, sourceVersion, ...parts };
}

type BuildOpenDataParquetCacheOptions = Readonly<{
  listing: BuildListing;
  buildId: string;
  dependencies: OpenDataParquetCacheDependencies;
  maxPartBytes?: number;
  pageRetryDelayMs?: number;
  completeSampleCsv?: string;
}>;

/**
 * Builds a Parquet copy of an API-backed catalog listing's whole source and
 * uploads it to the `opendata` bucket as a folder of parts.
 *
 * The listing's pipeline decides how its source is downloaded: its config's
 * `download` block says whether its API pages, and its download script says
 * where each page or file is. This server knows nothing about any one API.
 * A paged source is downloaded, converted, and uploaded one part at a time,
 * so a source of any size needs only about one part of disk. A source that
 * is one file is downloaded whole, gzipped on disk when it is a CSV or JSON.
 *
 * A complete column type sample, when one is given, is copied in place of
 * the source: the source is only asked for its version. A listing with a
 * freshness probe has its probe read before and after the download, and its
 * token is the copy's source version. A copy whose source changed while it
 * downloaded mixes two versions, so it fails: by the probe when there is
 * one, or else by a paged download's own token. A failed build deletes the
 * parts it uploaded. Recording a copy on the listing, and deleting the copy
 * it replaces, is the caller's job.
 *
 * @param options.listing The listing, with the pipeline that wrote it.
 * @param options.buildId The build's id, which names the copy's folder.
 * @param options.dependencies The pipeline, source, and Storage steps.
 * @param options.maxPartBytes About how large each part grows.
 * @param options.pageRetryDelayMs How long to wait before the first retry
 *   of a failed page download. Each later retry waits longer.
 * @param options.completeSampleCsv A column type sample vouched for as the
 *   whole source, copied instead of downloading the source.
 * @returns The copy that was written.
 * @throws `ParquetCopyError` when the source is empty or changed.
 */
export async function buildOpenDataParquetCache(
  options: BuildOpenDataParquetCacheOptions,
): Promise<OpenDataParquetCache> {
  const { listing, dependencies } = options;
  const { download, pageRows } = await _readDownload({ listing, dependencies });
  const sourceVersion = await _readStartingSourceVersion({
    listing,
    download,
    dependencies,
  });
  const folderPath = buildParquetCacheFolderPath({
    catalogListingId: listing.id,
    buildId: options.buildId,
  });
  await mkdir(tmpdir(), { recursive: true });
  const tempDir = await mkdtemp(join(tmpdir(), PARQUET_COPY_TEMP_PREFIX));
  const context: CopyContext = {
    folderPath,
    tempDir,
    maxPartBytes: options.maxPartBytes ?? DEFAULT_MAX_PART_BYTES,
    pageRetryDelayMs: options.pageRetryDelayMs ?? 2000,
    dependencies,
  };
  try {
    return await _runCopyIntoFolder({
      context,
      listing,
      download,
      pageRows,
      sourceVersion,
      completeSampleCsv: options.completeSampleCsv,
    });
  } catch (error) {
    await dependencies.removeFolder(folderPath);
    throw error;
  } finally {
    await rm(tempDir, { force: true, recursive: true });
  }
}
