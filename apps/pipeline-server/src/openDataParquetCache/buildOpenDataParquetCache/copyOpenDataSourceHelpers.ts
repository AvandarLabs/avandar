/** Source download, conversion, and part-upload helpers for cache builds. */

import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { convertJsonFileToParquetParts } from "@pipeline-server/openDataParquetCache/convertToParquetParts/convertJsonFileToParquetParts/convertJsonFileToParquetParts";
import {
  convertCsvFileToParquetParts,
  convertCsvPageToParquetFile,
  mergeParquetFilesIntoPart,
  splitParquetFileIntoParts,
  summarizeParquetParts,
} from "@pipeline-server/openDataParquetCache/convertToParquetParts/convertToParquetParts";
import { match } from "ts-pattern";
import { buildParquetCachePartName } from "$/connectors/open-data/buildParquetCachePartPath/buildParquetCachePartPath";
import { ParquetCopyError } from "./ParquetCopyError";
import type {
  CopyContext,
  WrittenParts,
} from "./buildOpenDataParquetCache.types";
import type {
  ListingDownloadColumn,
  PagedListingDownload,
  WholeFileListingDownload,
} from "@avandar/etl";

/** How many times a page download is tried before the build fails. */
const PAGE_ATTEMPTS = 3;

/**
 * What a whole source file on disk holds, which decides how it is converted:
 * a downloaded file's own format, or CSV for a complete column type sample.
 */
type SourceFileFormat =
  | Readonly<{ contentKind: "csv" | "parquet" }>
  | Readonly<{
      contentKind: "json";
      recordsField: string;
      columns: readonly ListingDownloadColumn[];
    }>;

/** Pages staged on disk until there are enough of them for a part. */
type StagedPages = { paths: string[]; byteSize: number };

/** Uploads parts in order, returning their total size in bytes. */
async function _uploadParts(
  options: Readonly<{ context: CopyContext; partPaths: readonly string[] }>,
): Promise<number> {
  const { context, partPaths } = options;
  let byteSize = 0;
  for (const partPath of partPaths) {
    byteSize += (await stat(partPath)).size;
    await context.dependencies.uploadPart({
      objectPath: `${context.folderPath}/${basename(partPath)}`,
      partPath,
    });
  }
  return byteSize;
}

/** Where a whole-file source lands in the build's temp folder. */
function _getSourceFileName(download: WholeFileListingDownload): string {
  return match(download.contentKind)
    .with("csv", () => {
      return "source.csv.gz";
    })
    .with("json", () => {
      return "source.json.gz";
    })
    .with("parquet", () => {
      return "source.parquet";
    })
    .exhaustive();
}

async function _convertWholeFile(options: {
  format: SourceFileFormat;
  sourcePath: string;
  partsDir: string;
  maxPartBytes: number;
}): Promise<string[]> {
  const { format, sourcePath, ...partOptions } = options;
  return await match(format)
    .with({ contentKind: "csv" }, async () => {
      return await convertCsvFileToParquetParts({
        csvPath: sourcePath,
        ...partOptions,
      });
    })
    .with({ contentKind: "json" }, async (jsonDownload) => {
      return await convertJsonFileToParquetParts({
        jsonPath: sourcePath,
        recordsField: jsonDownload.recordsField,
        columns: jsonDownload.columns,
        ...partOptions,
      });
    })
    .with({ contentKind: "parquet" }, async () => {
      return await splitParquetFileIntoParts({
        parquetPath: sourcePath,
        ...partOptions,
      });
    })
    .exhaustive();
}

/**
 * Converts a source file on disk into parts and uploads them, deleting the
 * source file first.
 */
async function _copySourceFile(
  options: Readonly<{
    context: CopyContext;
    sourcePath: string;
    format: SourceFileFormat;
  }>,
): Promise<WrittenParts> {
  const { context, sourcePath, format } = options;
  const partsDir = join(context.tempDir, "parts");
  await mkdir(partsDir);
  const partPaths = await _convertWholeFile({
    format,
    sourcePath,
    partsDir,
    maxPartBytes: context.maxPartBytes,
  });
  // The source can be far larger than its parts, so it goes first.
  await rm(sourcePath, { force: true });
  const summary = await summarizeParquetParts(partPaths);
  if (summary.rowCount === 0) {
    throw new ParquetCopyError("source-empty");
  }
  const byteSize = await _uploadParts({ context, partPaths });
  return { partCount: partPaths.length, byteSize, ...summary };
}

async function _sleep(ms: number): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Downloads one page to disk and converts it to Parquet, trying again after
 * a failed download, so one dropped connection costs a page rather than the
 * whole build.
 */
async function _downloadPage(options: {
  context: CopyContext;
  download: PagedListingDownload;
  afterCursor: string | undefined;
  pageIndex: number;
}): Promise<{ parquetPath: string; rowCount: number; lastCursor?: string }> {
  const { context, download, pageIndex } = options;
  const csvPath = join(context.tempDir, `page-${pageIndex}.csv`);
  const parquetPath = join(context.tempDir, `page-${pageIndex}.parquet`);
  const url = download.buildPageUrl(options.afterCursor);
  for (let attempt = 1; ; attempt += 1) {
    try {
      await context.dependencies.downloadToFile({ url, filePath: csvPath });
      break;
    } catch (error) {
      if (attempt >= PAGE_ATTEMPTS) {
        throw error;
      }
      await _sleep(context.pageRetryDelayMs * attempt);
    }
  }
  const page = await convertCsvPageToParquetFile({
    csvPath,
    parquetPath,
    columns: download.columns,
    cursorColumn: download.cursorColumn,
  });
  await rm(csvPath, { force: true });
  return { parquetPath, ...page };
}

/** Merges the staged pages into the next part, uploads it, and clears them. */
async function _uploadStagedPages(options: {
  context: CopyContext;
  staged: StagedPages;
  partIndex: number;
  cursorColumn: string;
}): Promise<number> {
  const { context, staged } = options;
  const partPath = join(
    context.tempDir,
    buildParquetCachePartName(options.partIndex),
  );
  await mergeParquetFilesIntoPart({
    parquetPaths: staged.paths,
    partPath,
    excludedColumn: options.cursorColumn,
  });
  const byteSize = await _uploadParts({ context, partPaths: [partPath] });
  await Promise.all(
    [...staged.paths, partPath].map((path) => {
      return rm(path, { force: true });
    }),
  );
  staged.paths = [];
  staged.byteSize = 0;
  return byteSize;
}

/**
 * Downloads a source that is one file, gzipped on disk when it is a CSV or
 * JSON, converts it into parts, and uploads them. Called by
 * `buildOpenDataParquetCache`.
 */
export async function copyWholeFile(
  options: Readonly<{
    context: CopyContext;
    download: WholeFileListingDownload;
  }>,
): Promise<WrittenParts> {
  const { context, download } = options;
  const sourcePath = join(context.tempDir, _getSourceFileName(download));
  await context.dependencies.downloadToFile({
    url: download.url,
    filePath: sourcePath,
    isGzipped: download.contentKind !== "parquet",
  });
  return await _copySourceFile({ context, sourcePath, format: download });
}

/**
 * Copies a column type sample that holds the whole source, so the source is
 * not downloaded again. Called by `buildOpenDataParquetCache`.
 */
export async function copyCompleteSample(
  options: Readonly<{ context: CopyContext; completeSampleCsv: string }>,
): Promise<WrittenParts> {
  const { context, completeSampleCsv } = options;
  const sourcePath = join(context.tempDir, "source.csv");
  await writeFile(sourcePath, completeSampleCsv);
  return await _copySourceFile({
    context,
    sourcePath,
    format: { contentKind: "csv" },
  });
}

/**
 * Uploads the staged pages as the next part, and counts that part in
 * `written`.
 */
async function _uploadNextPart({
  context,
  staged,
  written,
  cursorColumn,
}: {
  context: CopyContext;
  staged: StagedPages;
  written: { partCount: number; rowCount: number; byteSize: number };
  cursorColumn: string;
}): Promise<void> {
  written.byteSize += await _uploadStagedPages({
    context,
    staged,
    partIndex: written.partCount,
    cursorColumn,
  });
  written.partCount += 1;
}

/**
 * Downloads a paged source one page at a time, staging each page as Parquet
 * and uploading a part whenever the staged pages reach the part size. Called
 * by `buildOpenDataParquetCache`.
 */
export async function copyPages(
  options: Readonly<{
    context: CopyContext;
    download: PagedListingDownload;
    pageRows: number;
  }>,
): Promise<WrittenParts> {
  const { context, download, pageRows } = options;
  const staged: StagedPages = { paths: [], byteSize: 0 };
  const written = { partCount: 0, rowCount: 0, byteSize: 0 };
  const uploadStaged = async (): Promise<void> => {
    await _uploadNextPart({
      context,
      staged,
      written,
      cursorColumn: download.cursorColumn,
    });
  };
  let afterCursor: string | undefined;
  for (let pageIndex = 0; ; pageIndex += 1) {
    const page = await _downloadPage({
      context,
      download,
      afterCursor,
      pageIndex,
    });
    written.rowCount += page.rowCount;
    staged.paths.push(page.parquetPath);
    staged.byteSize += (await stat(page.parquetPath)).size;
    if (staged.byteSize >= context.maxPartBytes) {
      await uploadStaged();
    }
    if (page.rowCount < pageRows) {
      break;
    }
    afterCursor = page.lastCursor;
  }
  if (written.rowCount === 0) {
    throw new ParquetCopyError("source-empty");
  }
  if (staged.paths.length > 0) {
    await uploadStaged();
  }
  return { ...written, columns: download.columns };
}
