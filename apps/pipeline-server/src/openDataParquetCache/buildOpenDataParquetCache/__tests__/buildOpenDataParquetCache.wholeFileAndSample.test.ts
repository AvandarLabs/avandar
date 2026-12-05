/**
 * Whole-file, JSON, probe, and complete-sample tests for
 * `buildOpenDataParquetCache`.
 */

import { mkdir, rm } from "node:fs/promises";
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
  PROBE,
  readUploadedBucket,
} from "./buildOpenDataParquetCache.fixtures";
import type { ListingDownload } from "@avandar/etl";

describe("buildOpenDataParquetCache (whole-file and sample)", () => {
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

  it("downloads a whole file, gzipped on disk, when the API does not page", async () => {
    const dependencies = createTestDependencies({
      config: { paging: false, script: "./download.ts" },
      download: {
        paging: false,
        url: "file:whole",
        contentKind: "csv",
        sourceVersion: undefined,
      },
      bucketDir,
      files: { "file:whole": "country,cases\nChad,3\nMali,4\n" },
    });

    const copy = await buildOpenDataParquetCache({
      listing: LISTING,
      buildId: BUILD_ID,
      dependencies,
    });

    expect(dependencies.script).toHaveBeenCalledWith({
      listing: LISTING,
      pageRows: undefined,
    });
    expect(dependencies.downloadToFile).toHaveBeenCalledWith(
      expect.objectContaining({ url: "file:whole", isGzipped: true }),
    );
    expect(copy).toMatchObject({
      folderPath: FOLDER,
      partCount: 1,
      sourceVersion: expect.stringMatching(/^built:/),
      rowCount: 2,
      columns: [
        { name: "country", dataType: "VARCHAR" },
        { name: "cases", dataType: "BIGINT" },
      ],
    });
  });

  describe("a JSON source", () => {
    const JSON_DOWNLOAD: ListingDownload = {
      paging: false,
      url: "file:json",
      contentKind: "json",
      recordsField: "value",
      columns: [
        { name: "SpatialDim", dataType: "VARCHAR" },
        { name: "NumericValue", dataType: "DOUBLE" },
        { name: "Date", dataType: "TIMESTAMP" },
      ],
      sourceVersion: "from-script",
    };
    const JSON_FILES = {
      "file:json": JSON.stringify({
        value: [
          {
            SpatialDim: "SDN",
            NumericValue: 3,
            Date: "2016-09-21T13:42:00+02:00",
          },
          { SpatialDim: "TCD", NumericValue: 4, Date: "2017-01-01T00:00:00Z" },
        ],
      }),
    };

    it("downloads it gzipped and copies its rows with the declared types", async () => {
      const dependencies = createTestDependencies({
        config: { paging: false, script: "./download.ts" },
        download: JSON_DOWNLOAD,
        bucketDir,
        files: JSON_FILES,
      });

      const copy = await buildOpenDataParquetCache({
        listing: LISTING,
        buildId: BUILD_ID,
        dependencies,
      });

      expect([
        vi.mocked(dependencies.downloadToFile).mock.calls[0]?.[0],
        copy.columns,
        await readUploadedBucket(
          bucketDir,
          'SELECT SpatialDim, "Date"::VARCHAR AS d FROM $copy',
        ),
      ]).toEqual([
        expect.objectContaining({
          filePath: expect.stringMatching(/source\.json\.gz$/),
          isGzipped: true,
        }),
        [
          { name: "SpatialDim", dataType: "VARCHAR" },
          { name: "NumericValue", dataType: "DOUBLE" },
          { name: "Date", dataType: "TIMESTAMP" },
        ],
        [
          { SpatialDim: "SDN", d: "2016-09-21 11:42:00" },
          { SpatialDim: "TCD", d: "2017-01-01 00:00:00" },
        ],
      ]);
    });

    it("records the listing's probe token as the copy's source version, not the script's", async () => {
      const dependencies = createTestDependencies({
        config: { paging: false, script: "./download.ts" },
        download: JSON_DOWNLOAD,
        bucketDir,
        files: JSON_FILES,
        probeCounts: [2],
      });

      const copy = await buildOpenDataParquetCache({
        listing: { ...LISTING, freshnessProbe: PROBE },
        buildId: BUILD_ID,
        dependencies,
      });

      expect(copy.sourceVersion).toBe("2");
    });

    it("fails, and deletes what it uploaded, when the probe token moved during the download", async () => {
      const dependencies = createTestDependencies({
        config: { paging: false, script: "./download.ts" },
        download: JSON_DOWNLOAD,
        bucketDir,
        files: JSON_FILES,
        probeCounts: [2, 3],
      });

      await expect(
        buildOpenDataParquetCache({
          listing: { ...LISTING, freshnessProbe: PROBE },
          buildId: BUILD_ID,
          dependencies,
        }),
      ).rejects.toMatchObject({ code: "source-changed" });
      expect(dependencies.removeFolder).toHaveBeenCalledWith(FOLDER);
    });
  });

  it("copies a complete sample instead of downloading the source", async () => {
    const download = createPagedDownload();
    const dependencies = createTestDependencies({
      config: { paging: true, pageRows: 2, script: "./download.ts" },
      download,
      bucketDir,
    });

    const copy = await buildOpenDataParquetCache({
      listing: LISTING,
      buildId: BUILD_ID,
      dependencies,
      completeSampleCsv: "county,cases\nKings,3\nQueens,4\nBronx,5\n",
    });

    expect(dependencies.downloadToFile).not.toHaveBeenCalled();
    expect(
      download.paging && download.readSourceVersion,
    ).not.toHaveBeenCalled();
    expect(copy).toMatchObject({
      folderPath: FOLDER,
      partCount: 1,
      sourceVersion: "v1",
      rowCount: 3,
      columns: [
        { name: "county", dataType: "VARCHAR" },
        { name: "cases", dataType: "BIGINT" },
      ],
    });
    expect(
      await readUploadedBucket(
        bucketDir,
        "SELECT county FROM $copy ORDER BY cases",
      ),
    ).toEqual([{ county: "Kings" }, { county: "Queens" }, { county: "Bronx" }]);
  });

  it("fails on a complete sample with no rows", async () => {
    const dependencies = createTestDependencies({
      config: { paging: true, pageRows: 2, script: "./download.ts" },
      download: createPagedDownload(),
      bucketDir,
    });

    await expect(
      buildOpenDataParquetCache({
        listing: LISTING,
        buildId: BUILD_ID,
        dependencies,
        completeSampleCsv: "county,cases\n",
      }),
    ).rejects.toMatchObject({ code: "source-empty" });
    expect(dependencies.uploadedPaths).toEqual([]);
  });
});
