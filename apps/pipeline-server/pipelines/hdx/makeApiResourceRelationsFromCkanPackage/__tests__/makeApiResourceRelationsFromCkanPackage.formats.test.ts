/**
 * Format and scope filtering tests for
 * `makeApiResourceRelationsFromCkanPackage`.
 */

import { makeApiResourceRelationsFromCkanPackage } from "@pipelines/hdx/makeApiResourceRelationsFromCkanPackage/makeApiResourceRelationsFromCkanPackage";
import { describe, expect, it, vi } from "vitest";
import {
  CKAN_DRIVE,
  createPackageWithOneCsv,
  createTestMetrics,
  CSV_SCOPE,
  MAPPED_FIELDS,
  OTHER_SCOPE,
  PARQUET_SCOPE,
  readSniffedColumns,
} from "./makeApiResourceRelationsFromCkanPackage.fixtures";
import type { CkanPackage } from "$/connectors/open-data/CkanClient/CkanClient.types";
import { prop } from "@avandar/utils";

describe("makeApiResourceRelationsFromCkanPackage (formats and scopes)", () => {
  it("builds one relation per readable resource of the scope's format, dated by metadata_modified", async () => {
    const ckanPackage: CkanPackage = {
      sourceRecord: {},
      id: "c3429f0e",
      name: "movement-range-maps",
      metadata_modified: "2025-11-19T10:29:46.280529",
      resources: [
        {
          id: "readme-1",
          name: "README.txt",
          format: "TXT",
          url: "https://data.humdata.org/dataset/x/resource/readme-1/download/readme.txt",
          url_type: "upload",
          size: 100,
          hash: "",
          last_modified: undefined,
          mimetype: undefined,
          datastore_active: false,
        },
        {
          id: "csv-1",
          name: "data.csv",
          format: "CSV",
          url: "https://data.humdata.org/dataset/x/resource/csv-1/download/data.csv",
          url_type: "upload",
          size: 200,
          hash: "abc",
          last_modified: "2026-01-01T00:00:00Z",
          mimetype: undefined,
          datastore_active: false,
        },
        {
          id: "parquet-1",
          name: "data.parquet",
          format: "parquet",
          url: "https://data.humdata.org/dataset/x/resource/parquet-1/download/data.parquet",
          url_type: "upload",
          size: 150,
          hash: "def",
          last_modified: "2026-01-02T00:00:00Z",
          mimetype: undefined,
          datastore_active: false,
        },
      ],
    };

    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      unmappedSourceRecord: {},
      mappedFields: MAPPED_FIELDS,
      ckanPackage,
      scope: CSV_SCOPE,
      readFileColumns: readSniffedColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(relations).toEqual([
      {
        kind: "api_resource",
        externalDatasetId: "movement-range-maps",
        apiResourceId: "csv-1",
        apiResourceFormat: "CSV",
        displayName: "data.csv",
        organization1Name: "Test Org",
        sourceUpdatedAt: new Date("2025-11-19T10:29:46.280Z"),
        sourceAssetType: "upload",
        sourceUrl:
          "https://data.humdata.org/dataset/movement-range-maps/resource/csv-1",
        sourceDownloadUrl:
          "https://data.humdata.org/dataset/x/resource/csv-1/download/data.csv",
        columns: [],
        sourceSizeBytes: 200,
      },
    ]);
  });

  it("uses the headers HDX recorded instead of reading the file", async () => {
    const readFileColumns = vi.fn(readSniffedColumns);

    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      unmappedSourceRecord: {},
      mappedFields: MAPPED_FIELDS,
      ckanPackage: createPackageWithOneCsv({ fileHeaders: ["adm1", "year"] }),
      scope: CSV_SCOPE,
      readFileColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(
      relations[0]?.columns.map(prop("name")),
    ).toEqual(["adm1", "year"]);
    expect(readFileColumns).not.toHaveBeenCalled();
  });

  it("lists a Parquet resource whose columns cannot be read as unloadable", async () => {
    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      unmappedSourceRecord: {},
      mappedFields: MAPPED_FIELDS,
      ckanPackage: createPackageWithOneCsv({ format: "Parquet" }),
      scope: PARQUET_SCOPE,
      readFileColumns: async () => {
        return undefined;
      },
      metrics: createTestMetrics().metrics,
    });

    expect(
      relations.map((relation) => {
        return [relation.isWorkspaceLoadable, relation.columns];
      }),
    ).toEqual([[false, []]]);
  });

  it("lists a CSV that HDX does not host as unloadable, without reading it", async () => {
    const readFileColumns = vi.fn(readSniffedColumns);

    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      unmappedSourceRecord: {},
      mappedFields: MAPPED_FIELDS,
      ckanPackage: createPackageWithOneCsv({
        url: "http://example.invalid/data.csv",
        url_type: "",
        fileHeaders: ["adm1"],
      }),
      scope: CSV_SCOPE,
      readFileColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(
      relations.map((relation) => {
        return [
          relation.isWorkspaceLoadable,
          relation.columns,
          relation.sourceAssetType,
          relation.sourceDownloadUrl,
        ];
      }),
    ).toEqual([[false, [], undefined, "http://example.invalid/data.csv"]]);
    expect(readFileColumns).not.toHaveBeenCalled();
  });

  it("lists every other format in the other scope as unloadable, without reading it", async () => {
    const readFileColumns = vi.fn(readSniffedColumns);
    const [csvResource] = createPackageWithOneCsv({}).resources;
    const ckanPackage: CkanPackage = {
      ...createPackageWithOneCsv({}),
      resources: [
        csvResource!,
        { ...csvResource!, id: "pdf-1", format: "PDF" },
        { ...csvResource!, id: "parquet-1", format: "parquet" },
        { ...csvResource!, id: "blank-1", format: "" },
      ],
    };

    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      unmappedSourceRecord: {},
      mappedFields: MAPPED_FIELDS,
      ckanPackage,
      scope: OTHER_SCOPE,
      readFileColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(
      relations.map((relation) => {
        return [
          relation.apiResourceId,
          relation.apiResourceFormat,
          relation.isWorkspaceLoadable,
          relation.columns,
        ];
      }),
    ).toEqual([
      ["pdf-1", "PDF", false, []],
      ["blank-1", undefined, false, []],
    ]);
    expect(readFileColumns).not.toHaveBeenCalled();
  });

  it("returns no relations when the dataset has no resource in the scope's format", async () => {
    const ckanPackage: CkanPackage = {
      sourceRecord: {},
      id: "c3429f0e",
      name: "docs-only-dataset",
      metadata_modified: undefined,
      resources: [
        {
          id: "readme-1",
          name: "README.txt",
          format: "TXT",
          url: "https://data.humdata.org/dataset/x/resource/readme-1/download/readme.txt",
          url_type: "upload",
          size: 100,
          hash: "",
          last_modified: undefined,
          mimetype: undefined,
          datastore_active: false,
        },
      ],
    };

    expect(
      await makeApiResourceRelationsFromCkanPackage({
        drive: CKAN_DRIVE,
        unmappedSourceRecord: {},
        mappedFields: MAPPED_FIELDS,
        ckanPackage,
        scope: CSV_SCOPE,
        readFileColumns: readSniffedColumns,
        metrics: createTestMetrics().metrics,
      }),
    ).toEqual([]);
  });

  it("keeps only the scope's format, whatever the resource's case", async () => {
    const ckanPackage: CkanPackage = {
      sourceRecord: {},
      id: "c3429f0e",
      name: "movement-range-maps",
      metadata_modified: "2025-11-19T10:29:46.280529",
      resources: [
        {
          id: "csv-1",
          name: "data.csv",
          format: "CSV",
          url: "https://data.humdata.org/dataset/x/resource/csv-1/download/data.csv",
          url_type: "upload",
          size: 200,
          hash: "abc",
          last_modified: undefined,
          mimetype: undefined,
          datastore_active: false,
        },
        {
          id: "parquet-1",
          name: "data.parquet",
          format: "parquet",
          url: "https://data.humdata.org/dataset/x/resource/parquet-1/download/data.parquet",
          url_type: "upload",
          size: 150,
          hash: "def",
          last_modified: undefined,
          mimetype: undefined,
          datastore_active: false,
        },
      ],
    };

    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      unmappedSourceRecord: {},
      mappedFields: MAPPED_FIELDS,
      ckanPackage,
      scope: PARQUET_SCOPE,
      readFileColumns: readSniffedColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(
      relations.map((relation) => {
        return [relation.apiResourceId, relation.apiResourceFormat];
      }),
    ).toEqual([["parquet-1", "PARQUET"]]);
  });
});
