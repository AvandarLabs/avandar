/** Shared fixtures for `buildOpenDataParquetCache` tests. */

import { readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { gzipSync } from "node:zlib";
import { createNodeDuckDb } from "@avandar/etl";
import { vi } from "vitest";
import type { OpenDataHttp } from "$/connectors/open-data/CkanClient/CkanClient.types";
import type {
  FreshnessProbe,
  ListingDownload,
  PipelineDownloadConfig,
} from "@avandar/etl";
import type { OpenDataParquetCacheDependencies } from "@pipeline-server/openDataParquetCache/buildOpenDataParquetCache/buildOpenDataParquetCache";

/** Example API-backed catalog listing fixture. */
export const LISTING = {
  /** ID used by the build open data parquet cache test assertions. */
  id: "5b89fc55-586d-485f-8526-3c7a9a1b0d90",
  /**
   * Pipeline name used by the build open data parquet cache test assertions.
   */
  pipelineName: "example",
  /** API base URL used by the build open data parquet cache test assertions. */
  apiBaseUrl: "https://data.example.gov",
  /**
   * API resource ID used by the build open data parquet cache test assertions.
   */
  apiResourceId: "abcd-1234",
  /**
   * External dataset ID used by the build open data parquet cache test
   * assertions.
   */
  externalDatasetId: "abcd-1234",
  /**
   * API resource format used by the build open data parquet cache test
   * assertions.
   */
  apiResourceFormat: "CSV",
};

/** Fixed build id used across Parquet cache tests. */
export const BUILD_ID = "9f1d2c3b-0000-4000-8000-000000000002";

/** Expected storage folder for `LISTING` and `BUILD_ID`. */
export const FOLDER = `catalog-cache/${LISTING.id}/${BUILD_ID}`;

/** Three pages of two rows, then an empty one: page URLs carry the cursor. */
export const PAGES: Readonly<Record<string, string>> = {
  "page:start":
    '":id","county","cases"\n"r-9","Kings","3"\n"r-2","Queens","4"\n',
  "page:r-2":
    '":id","county","cases"\n"r-7","Bronx","5"\n"r-1","Richmond","6"\n',
  "page:r-1": '":id","county","cases"\n"r-4","Erie","7"\n',
};

/** Example JSON freshness probe fixture. */
export const PROBE: FreshnessProbe = {
  url: `${LISTING.apiBaseUrl}/abcd-1234?$top=1`,
  token: { kind: "json-paths", paths: [["count"]] },
};

/** Builds a fake paged download descriptor with optional overrides. */
export function createPagedDownload(
  overrides: Partial<Extract<ListingDownload, { paging: true }>> = {},
): ListingDownload {
  return {
    paging: true,
    sourceVersion: "v1",
    columns: [
      { name: "county", dataType: "VARCHAR" },
      { name: "cases", dataType: "DOUBLE" },
    ],
    cursorColumn: ":id",
    buildPageUrl: (afterCursor) => {
      return `page:${afterCursor ?? "start"}`;
    },
    readSourceVersion: vi.fn().mockResolvedValue("v1"),
    ...overrides,
  };
}

/** A probe client whose answers count up through `counts`, one per read. */
function _createProbeHttp(counts: readonly number[]): OpenDataHttp {
  let readIndex = 0;
  return {
    get: vi.fn(),
    getBytes: vi.fn(async () => {
      const count = counts[Math.min(readIndex, counts.length - 1)];
      readIndex += 1;
      return new TextEncoder().encode(
        JSON.stringify({ count }),
      ) as Uint8Array<ArrayBuffer>;
    }),
  };
}

type CreateTestDependenciesOptions = {
  config: PipelineDownloadConfig;
  download: ListingDownload;
  bucketDir: string;
  files?: Readonly<Record<string, string>>;
  probeCounts?: readonly number[];
};

/** Uploads land in a local folder, so a test reads what was uploaded. */
export function createTestDependencies(
  args: CreateTestDependenciesOptions,
): OpenDataParquetCacheDependencies & {
  uploadedPaths: string[];
  script: ReturnType<typeof vi.fn>;
} {
  const uploadedPaths: string[] = [];
  const script = vi.fn().mockResolvedValue(args.download);
  return {
    uploadedPaths,
    script,
    probeHttp: _createProbeHttp(args.probeCounts ?? [1]),
    loadPipelineDownload: vi.fn().mockResolvedValue({
      download: args.config,
      script,
    }),
    downloadToFile: vi.fn(async ({ url, filePath, isGzipped }) => {
      const body = (args.files ?? PAGES)[url] ?? '":id","county","cases"\n';
      await writeFile(filePath, isGzipped ? gzipSync(body) : body);
      return body.length;
    }),
    uploadPart: vi.fn(async ({ objectPath, partPath }) => {
      uploadedPaths.push(objectPath);
      await writeFile(
        join(args.bucketDir, basename(objectPath)),
        await readFile(partPath),
      );
    }),
    removeFolder: vi.fn(),
  };
}

/** Runs a DuckDB query against all Parquet parts uploaded to `bucketDir`. */
export async function readUploadedBucket(
  bucketDir: string,
  sql: string,
): Promise<readonly unknown[]> {
  const db = createNodeDuckDb();
  try {
    return await db.runRawQuery(
      sql.replace("$copy", `read_parquet('${bucketDir}/*.parquet')`),
    );
  } finally {
    await db.close();
  }
}
