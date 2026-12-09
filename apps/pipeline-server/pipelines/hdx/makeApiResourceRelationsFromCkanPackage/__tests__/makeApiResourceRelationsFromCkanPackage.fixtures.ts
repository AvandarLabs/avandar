/** Shared fixtures for `makeApiResourceRelationsFromCkanPackage` tests. */

import type { CkanPackage } from "$/connectors/open-data/CkanClient/CkanClient.types";
import type { EtlPipelineMetrics, RelationColumn } from "@avandar/etl";
import type { HdxDrive } from "@pipelines/hdx/hdxDrive";
import type { HdxScope } from "@pipelines/hdx/hdxScopes";

/** Default HDX drive fixture for CKAN relation tests. */
export const CKAN_DRIVE: HdxDrive = {
  baseUrl: "https://data.humdata.org",
  organizationLabels: { 1: "Organization" },
};

/** Default mapped catalog fields fixture. */
export const MAPPED_FIELDS = {
  /**
   * Organization1 name used by the make API resource relations from ckan
   * package test assertions.
   */
  organization1Name: "Test Org",
};

/** CSV-scoped HDX crawl configuration. */
export const CSV_SCOPE: HdxScope = { key: "format:csv", resourceFormat: "CSV" };

/** Parquet-scoped HDX crawl configuration. */
export const PARQUET_SCOPE: HdxScope = {
  key: "format:parquet",
  resourceFormat: "Parquet",
};

/** Catch-all HDX scope excluding CSV and Parquet resources. */
export const OTHER_SCOPE: HdxScope = {
  key: "format:other",
  resourceFormat: undefined,
  excludedFormats: ["CSV", "Parquet"],
};

/** Sample sniffed columns returned by fake DuckDB column readers. */
export const SNIFFED_COLUMNS: RelationColumn[] = [
  { name: "value", originalDataType: "DOUBLE", castDataType: "DOUBLE" },
];

/** Builds a CKAN package containing one configurable CSV resource. */
export function createPackageWithOneCsv(
  overrides: Partial<CkanPackage["resources"][number]>,
): CkanPackage {
  return {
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
        ...overrides,
      },
    ],
  };
}

/** Stub column reader returning `SNIFFED_COLUMNS`. */
export async function readSniffedColumns(): Promise<readonly RelationColumn[]> {
  return SNIFFED_COLUMNS;
}

/** Creates an in-memory pipeline metrics spy for relation tests. */
export function createTestMetrics(): {
  metrics: EtlPipelineMetrics;
  values: Record<string, number>;
} {
  const values: Record<string, number> = {};
  const metrics: EtlPipelineMetrics = {
    increment: (name, by = 1) => {
      values[name] = (values[name] ?? 0) + by;
    },
    time: async (name, work) => {
      values[name] = (values[name] ?? 0) + 1;
      return work();
    },
  };
  return { metrics, values };
}
