import type { OpenDataHttp } from "$/connectors/open-data/CkanClient/CkanClient.types";
import type {
  ListingDownloadScript,
  PipelineDownloadConfig,
} from "@avandar/etl";
import type { ParquetCacheColumn } from "@pipeline-server/openDataParquetCache/convertToParquetParts/convertToParquetParts";

/** The steps of a build that reach a pipeline, a source, or Storage. */
export type OpenDataParquetCacheDependencies = {
  /** Loads a pipeline's `download` config and its download script. */
  loadPipelineDownload: (pipelineName: string) => Promise<{
    download: PipelineDownloadConfig;
    script: ListingDownloadScript;
  }>;
  /**
   * Streams a URL to a file, gzipping it as it is written when asked, and
   * returns the file's size in bytes.
   */
  downloadToFile: (args: {
    url: string;
    filePath: string;
    isGzipped?: boolean;
  }) => Promise<number>;
  /** Uploads one part to `objectPath` in the `opendata` bucket. */
  uploadPart: (args: { objectPath: string; partPath: string }) => Promise<void>;
  /** Deletes every object under a folder of the `opendata` bucket. */
  removeFolder: (folderPath: string) => Promise<void>;
  /** Reads a listing's freshness probe, when the listing has one. */
  probeHttp: OpenDataHttp;
};

/** The Parquet copy a build wrote. */
export type OpenDataParquetCache = Readonly<{
  /** The `opendata` folder holding `part-00000.parquet` onward. */
  folderPath: string;
  partCount: number;
  /** The freshness token of the source the copy was built from. */
  sourceVersion: string;
  rowCount: number;
  byteSize: number;
  columns: readonly ParquetCacheColumn[];
}>;

/** Why a build could not write a copy of a source it could read. */
export type ParquetCopyErrorCode = "source-empty" | "source-changed";

/** A build that read its source but could not write a copy of it. */
export class ParquetCopyError extends Error {
  readonly code: ParquetCopyErrorCode;

  constructor(code: ParquetCopyErrorCode) {
    super(
      code === "source-empty"
        ? "The source has no rows to copy"
        : "The source changed while it was being copied",
    );
    this.name = "ParquetCopyError";
    this.code = code;
  }
}

/** What one build is writing, shared by its steps. */
export type CopyContext = Readonly<{
  folderPath: string;
  tempDir: string;
  maxPartBytes: number;
  pageRetryDelayMs: number;
  dependencies: OpenDataParquetCacheDependencies;
}>;

/** What a copy's parts hold, before the copy is described. */
export type WrittenParts = Readonly<{
  partCount: number;
  rowCount: number;
  byteSize: number;
  columns: readonly ParquetCacheColumn[];
}>;
