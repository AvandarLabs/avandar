/** Paged download and lifecycle tests for `buildOpenDataParquetCache`. */

import { access, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildOpenDataParquetCache } from "@pipeline-server/openDataParquetCache/buildOpenDataParquetCache/buildOpenDataParquetCache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BUILD_ID,
  createPagedDownload,
  createTestDependencies,
  FOLDER,
  LISTING,
  readUploadedBucket,
} from "./buildOpenDataParquetCache.fixtures";

describe("buildOpenDataParquetCache (paged)", () => {
  let bucketDir: string;

  beforeEach(async () => {
    bucketDir = join(
      tmpdir(),
      `odc-bucket-${Math.random().toString(36).slice(2)}`,
    );
    await mkdir(bucketDir);
  });

  afterEach(async () => {
    await rm(bucketDir, { force: true, recursive: true });
  });

  it("pages through the source and uploads every row, without the cursor", async () => {
    const dependencies = createTestDependencies({
      config: { paging: true, pageRows: 2, script: "./download.ts" },
      download: createPagedDownload(),
      bucketDir,
    });

    const copy = await buildOpenDataParquetCache({
      listing: LISTING,
      buildId: BUILD_ID,
      dependencies,
    });

    expect(dependencies.loadPipelineDownload).toHaveBeenCalledWith("example");
    expect(dependencies.script).toHaveBeenCalledWith({
      listing: LISTING,
      pageRows: 2,
    });
    expect(dependencies.downloadToFile).toHaveBeenCalledTimes(3);
    expect(copy).toEqual({
      folderPath: FOLDER,
      partCount: dependencies.uploadedPaths.length,
      sourceVersion: "v1",
      rowCount: 5,
      byteSize: expect.any(Number),
      columns: [
        { name: "county", dataType: "VARCHAR" },
        { name: "cases", dataType: "DOUBLE" },
      ],
    });
    expect(dependencies.uploadedPaths[0]).toBe(`${FOLDER}/part-00000.parquet`);
    expect(
      await readUploadedBucket(
        bucketDir,
        "SELECT county FROM $copy ORDER BY cases",
      ),
    ).toEqual([
      { county: "Kings" },
      { county: "Queens" },
      { county: "Bronx" },
      { county: "Richmond" },
      { county: "Erie" },
    ]);
    expect(
      await readUploadedBucket(bucketDir, "SELECT * FROM $copy LIMIT 1"),
    ).toEqual([{ county: expect.any(String), cases: expect.any(Number) }]);
  });

  it("uploads a part each time the staged pages reach the part size", async () => {
    const dependencies = createTestDependencies({
      config: { paging: true, pageRows: 2, script: "./download.ts" },
      download: createPagedDownload(),
      bucketDir,
    });

    const copy = await buildOpenDataParquetCache({
      listing: LISTING,
      buildId: BUILD_ID,
      dependencies,
      maxPartBytes: 1,
    });

    expect(copy.partCount).toBe(3);
    expect(dependencies.uploadedPaths).toEqual([
      `${FOLDER}/part-00000.parquet`,
      `${FOLDER}/part-00001.parquet`,
      `${FOLDER}/part-00002.parquet`,
    ]);
  });

  it("fails, and deletes what it uploaded, when the source changed while it downloaded", async () => {
    const dependencies = createTestDependencies({
      config: { paging: true, pageRows: 2, script: "./download.ts" },
      download: createPagedDownload({
        readSourceVersion: vi.fn().mockResolvedValue("v2"),
      }),
      bucketDir,
    });

    await expect(
      buildOpenDataParquetCache({
        listing: LISTING,
        buildId: BUILD_ID,
        dependencies,
      }),
    ).rejects.toMatchObject({ code: "source-changed" });
    expect(dependencies.removeFolder).toHaveBeenCalledWith(FOLDER);
  });

  it("fails on a source with no rows", async () => {
    const dependencies = createTestDependencies({
      config: { paging: true, pageRows: 2, script: "./download.ts" },
      download: createPagedDownload(),
      bucketDir,
      files: {},
    });

    await expect(
      buildOpenDataParquetCache({
        listing: LISTING,
        buildId: BUILD_ID,
        dependencies,
      }),
    ).rejects.toMatchObject({ code: "source-empty" });
  });

  it("retries a page whose download fails", async () => {
    const dependencies = createTestDependencies({
      config: { paging: true, pageRows: 2, script: "./download.ts" },
      download: createPagedDownload(),
      bucketDir,
    });
    const downloadToFile = dependencies.downloadToFile;
    let isFirstAttempt = true;
    dependencies.downloadToFile = vi.fn(async (args) => {
      if (isFirstAttempt) {
        isFirstAttempt = false;
        throw new Error("connection reset");
      }
      return await downloadToFile(args);
    });

    const copy = await buildOpenDataParquetCache({
      listing: LISTING,
      buildId: BUILD_ID,
      dependencies,
      pageRetryDelayMs: 0,
    });

    expect(copy.rowCount).toBe(5);
  });

  it("refuses a script whose download does not match the config's paging", async () => {
    const dependencies = createTestDependencies({
      config: { paging: false, script: "./download.ts" },
      download: createPagedDownload(),
      bucketDir,
    });

    await expect(
      buildOpenDataParquetCache({
        listing: LISTING,
        buildId: BUILD_ID,
        dependencies,
      }),
    ).rejects.toThrow(/paging/);
  });

  it("deletes its temp files whether or not the build succeeds", async () => {
    let tempFilePath = "";
    const dependencies = createTestDependencies({
      config: { paging: true, pageRows: 2, script: "./download.ts" },
      download: createPagedDownload(),
      bucketDir,
    });
    const downloadToFile = dependencies.downloadToFile;
    dependencies.downloadToFile = vi.fn(async (args) => {
      tempFilePath = args.filePath;
      return await downloadToFile(args);
    });
    dependencies.uploadPart = vi
      .fn()
      .mockRejectedValue(new Error("storage is down"));

    await expect(
      buildOpenDataParquetCache({
        listing: LISTING,
        buildId: BUILD_ID,
        dependencies,
      }),
    ).rejects.toThrow("storage is down");
    await expect(access(tempFilePath)).rejects.toThrow();
  });
});
