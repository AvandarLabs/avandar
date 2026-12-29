/**
 * Metadata and field-mapping tests for
 * `makeApiResourceRelationsFromCkanPackage`.
 */

import { makeApiResourceRelationsFromCkanPackage } from "@pipelines/hdx/makeApiResourceRelationsFromCkanPackage/makeApiResourceRelationsFromCkanPackage";
import { describe, expect, it } from "vitest";
import {
  CKAN_DRIVE,
  createPackageWithOneCsv,
  createTestMetrics,
  CSV_SCOPE,
  MAPPED_FIELDS,
  readSniffedColumns,
} from "./makeApiResourceRelationsFromCkanPackage.fixtures";
import type { CkanPackage } from "$/connectors/open-data/CkanClient/CkanClient.types";

describe("makeApiResourceRelationsFromCkanPackage (metadata)", () => {
  it("reports the size CKAN records for each resource", async () => {
    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      unmappedSourceRecord: {},
      mappedFields: MAPPED_FIELDS,
      ckanPackage: createPackageWithOneCsv({
        fileHeaders: ["adm1"],
        size: 4096,
      }),
      scope: CSV_SCOPE,
      readFileColumns: readSniffedColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(relations[0]?.sourceSizeBytes).toBe(4096);
  });

  it("gives every resource relation of a package the same mapped fields", async () => {
    const [csvResource] = createPackageWithOneCsv({}).resources;
    const ckanPackage: CkanPackage = {
      ...createPackageWithOneCsv({ fileHeaders: ["adm1"] }),
      resources: [
        { ...csvResource!, fileHeaders: ["adm1"] },
        { ...csvResource!, id: "csv-2", fileHeaders: ["adm2"] },
      ],
    };

    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      unmappedSourceRecord: {},
      mappedFields: { ...MAPPED_FIELDS, tags: ["x"] },
      ckanPackage,
      scope: CSV_SCOPE,
      readFileColumns: readSniffedColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(
      relations.map((relation) => {
        return [relation.apiResourceId, relation.tags];
      }),
    ).toEqual([
      ["csv-1", ["x"]],
      ["csv-2", ["x"]],
    ]);
  });

  it("keeps what the package and the relation's own resource say that no column holds", async () => {
    const [csvResource] = createPackageWithOneCsv({}).resources;
    const ownResource = {
      id: "csv-1",
      name: "data.csv",
      format: "CSV",
      url: "https://data.humdata.org/dataset/x/resource/csv-1/download/data.csv",
      download_url:
        "https://data.humdata.org/dataset/x/resource/csv-1/download/data.csv",
      hdx_rel_url: "/dataset/x/resource/csv-1/download/data.csv",
      url_type: "upload",
      package_id: "c3429f0e",
      fs_check_info: [{ hxl_proxy_response: {} }],
      description: "Admin 1 boundaries.",
      size: 200,
    };
    const unmappedSourceRecord = {
      id: "c3429f0e",
      name: "movement-range-maps",
      metadata_modified: "2025-11-19T10:29:46.280529",
      title: "Movement range maps",
      resources: [ownResource, { id: "pdf-1", format: "PDF" }],
    };

    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      mappedFields: MAPPED_FIELDS,
      unmappedSourceRecord,
      ckanPackage: {
        ...createPackageWithOneCsv({ fileHeaders: ["adm1"] }),
        resources: [{ ...csvResource!, fileHeaders: ["adm1"] }],
      },
      scope: CSV_SCOPE,
      readFileColumns: readSniffedColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(relations[0]?.additionalSourceMetadata).toEqual({
      package: { id: "c3429f0e", title: "Movement range maps" },
      resource: { description: "Admin 1 boundaries.", size: 200 },
    });
  });

  it("leaves additional source metadata out when no field is left", async () => {
    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      mappedFields: MAPPED_FIELDS,
      unmappedSourceRecord: {
        name: "movement-range-maps",
        resources: [{ id: "csv-1", name: "data.csv", format: "CSV" }],
      },
      ckanPackage: createPackageWithOneCsv({ fileHeaders: ["adm1"] }),
      scope: CSV_SCOPE,
      readFileColumns: readSniffedColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(relations[0]).not.toHaveProperty("additionalSourceMetadata");
  });

  it("keeps a package whose resource list it cannot read, without a resource", async () => {
    const relations = await makeApiResourceRelationsFromCkanPackage({
      drive: CKAN_DRIVE,
      mappedFields: MAPPED_FIELDS,
      unmappedSourceRecord: { title: "Movement range maps", resources: "none" },
      ckanPackage: createPackageWithOneCsv({ fileHeaders: ["adm1"] }),
      scope: CSV_SCOPE,
      readFileColumns: readSniffedColumns,
      metrics: createTestMetrics().metrics,
    });

    expect(relations[0]?.additionalSourceMetadata).toEqual({
      package: { title: "Movement range maps" },
    });
  });
});
