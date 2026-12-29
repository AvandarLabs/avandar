import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadListingDownloadScript } from "@etl/ListingDownload/loadListingDownloadScript/loadListingDownloadScript";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const LISTING = {
  id: "5b89fc55-586d-485f-8526-3c7a9a1b0d90",
  apiBaseUrl: "https://data.example.gov",
  apiResourceId: "abcd-1234",
  externalDatasetId: "abcd-1234",
  apiResourceFormat: "CSV",
};

describe("loadListingDownloadScript", () => {
  let configDir: string;

  beforeEach(async () => {
    configDir = await mkdtemp(join(tmpdir(), "listing-download-"));
  });

  afterEach(async () => {
    await rm(configDir, { force: true, recursive: true });
  });

  it("imports the function named after the script's file, relative to the config's directory", async () => {
    await writeFile(
      join(configDir, "exampleListingDownload.mjs"),
      [
        "export async function exampleListingDownload({ listing }) {",
        "  return {",
        "    paging: false,",
        "    url: `${listing.apiBaseUrl}/file.csv`,",
        '    contentKind: "csv",',
        "    sourceVersion: undefined,",
        "  };",
        "}",
      ].join("\n"),
      "utf8",
    );

    const script = await loadListingDownloadScript({
      download: { paging: false, script: "./exampleListingDownload.mjs" },
      configDir,
    });

    await expect(script({ listing: LISTING })).resolves.toEqual({
      paging: false,
      url: "https://data.example.gov/file.csv",
      contentKind: "csv",
      sourceVersion: undefined,
    });
  });

  it("refuses a script whose export named after its file is not a function", async () => {
    await writeFile(
      join(configDir, "exampleListingDownload.mjs"),
      "export const exampleListingDownload = 1;\n",
    );

    await expect(
      loadListingDownloadScript({
        download: { paging: false, script: "./exampleListingDownload.mjs" },
        configDir,
      }),
    ).rejects.toThrow(
      /exampleListingDownload\.mjs must export a function named exampleListingDownload/,
    );
  });

  it("refuses a script that only has a default export", async () => {
    await writeFile(
      join(configDir, "exampleListingDownload.mjs"),
      "export default async () => ({ paging: false });\n",
    );

    await expect(
      loadListingDownloadScript({
        download: { paging: false, script: "./exampleListingDownload.mjs" },
        configDir,
      }),
    ).rejects.toThrow(
      /exampleListingDownload\.mjs must export a function named exampleListingDownload/,
    );
  });

  it("refuses a script whose file name is not a valid identifier", async () => {
    await writeFile(
      join(configDir, "example.download.mjs"),
      "export async function example() {}\n",
    );

    await expect(
      loadListingDownloadScript({
        download: { paging: false, script: "./example.download.mjs" },
        configDir,
      }),
    ).rejects.toThrow(
      /example\.download\.mjs: the script's file name must be a valid identifier/,
    );
  });
});
