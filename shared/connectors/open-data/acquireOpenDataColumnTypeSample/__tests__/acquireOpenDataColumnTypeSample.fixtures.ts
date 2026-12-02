import { vi } from "vitest";
import { OpenDataAcquisitionFailedError } from "$/connectors/open-data/openDataErrors.ts";
import { HttpClientError } from "$/utils/HttpClientFactory/HttpClientError.ts";
import type { ReadByteRange } from "$/connectors/open-data/acquireOpenDataColumnTypeSample/acquireOpenDataColumnTypeSample.ts";
import type { OpenDataHttp } from "$/connectors/open-data/CkanClient/CkanClient.types.ts";
import type { OpenDataAcquisitionFailureCode } from "$/connectors/open-data/openDataErrors.ts";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing.ts";

/** Base CKAN URL used in column type sample tests. */
export const CKAN_BASE_URL = "https://data.humdata.org";

/** CKAN resource identifier shared across sample test fixtures. */
export const RESOURCE_ID = "e3a18c4c-ec1b-457e-9f60-cee283c04e0c";

/** CKAN resource download URL shared across sample test fixtures. */
export const RESOURCE_URL = `${CKAN_BASE_URL}/dataset/5b89fc55/resource/e3a18c4c/download/op.csv`;

/** Base WHO GHO OData API URL used in OData sample tests. */
export const GHO_BASE_URL = "https://ghoapi.azureedge.net/api";

/** Synthetic network failure returned by mocked HTTP clients. */
export const NETWORK_ERROR = new HttpClientError({
  kind: "network",
  method: "GET",
});

/** Socrata catalog listing overrides used across completeness tests. */
export const SOCRATA_ENTRY_OVERRIDES: Partial<DataCatalogListing.T> = {
  apiService: "socrata",
  apiBaseUrl: "https://data.cityofnewyork.us",
  externalDatasetId: "gthc-hcne",
  apiResourceId: "gthc-hcne",
};

const TIMESTAMP = "2026-08-19T00:00:00+00:00";

const BASE_ENTRY: DataCatalogListing.T = {
  id: "5b89fc55-586d-485f-8526-3c7a9a1b0d90" as DataCatalogListing.Id,
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
  dateOfLastSync: undefined,
  dateOfLastUpdate: undefined,
  coverageStartDate: undefined,
  coverageEndDate: undefined,
  parquetFileName: undefined,
  displayName: "Operational Presence",
  pipelineName: "hdx",
  pipelineRunId: undefined,
  organization1Name: "OCHA",
  externalServiceName: undefined,
  externalDatasetId: "hdx-hapi-operational-presence",
  sourceUrl: undefined,
  isWorkspaceLoadable: true,
  sourceAssetType: undefined,
  sourceDownloadUrl: undefined,
  organization2Name: undefined,
  organization3Name: undefined,
  organization4Name: undefined,
  domains: undefined,
  tags: undefined,
  additionalSourceMetadata: undefined,
  driveId: undefined,
  canonicalUrls: undefined,
  license: undefined,
  updateFrequency: undefined,
  description: undefined,
  notes: undefined,
  metadata: undefined,
  accessKind: "api_resource",
  apiService: "ckan",
  apiBaseUrl: CKAN_BASE_URL,
  apiResourceId: RESOURCE_ID,
  apiResourceFormat: "CSV",
  parquetCacheStatus: undefined,
  parquetCacheBuildId: undefined,
  parquetCacheBuildStartedAt: undefined,
  parquetCacheFailureCode: undefined,
  parquetCacheFolderPath: undefined,
  parquetCachePartCount: undefined,
  parquetCacheSourceVersion: undefined,
  parquetCacheBuiltAt: undefined,
  parquetCacheRowCount: undefined,
  parquetCacheByteSize: undefined,
  parquetCacheCheckedAt: undefined,
  parquetCacheCheckedSourceVersion: undefined,
  companionListings: [],
  apiFreshnessProbe: undefined,
  pipelineScopeKeys: [],
  dateColumnTypeLastVerified: undefined,
  isInvalid: false,
  invalidDatasetReason: undefined,
};

/** Builds a DataCatalogListing fixture with optional field overrides. */
export function createSampleEntry(
  overrides: Readonly<Partial<DataCatalogListing.T>> = {},
): DataCatalogListing.T {
  return { ...BASE_ENTRY, ...overrides };
}

/** Builds an OData catalog listing fixture targeting `apiResourceId`. */
export function createODataEntry(
  apiResourceId = "WHS3_62",
): DataCatalogListing.T {
  return createSampleEntry({
    apiService: "odata",
    apiBaseUrl: GHO_BASE_URL,
    externalDatasetId: "gho",
    apiResourceId,
    apiResourceFormat: "ODATA",
  });
}

/** Builds an OpenDataHttp mock returning a single-resource CKAN package. */
export function createCkanHttp(format = "CSV"): OpenDataHttp {
  return {
    get: vi.fn(async () => {
      return {
        success: true,
        result: {
          id: "5b89fc55-586d-485f-8526-3c7a9a1b0d90",
          name: "hdx-hapi-operational-presence",
          metadata_modified: "2026-08-18T08:44:07.360475",
          resources: [
            {
              id: RESOURCE_ID,
              name: "op.csv",
              format,
              url: RESOURCE_URL,
              url_type: "upload",
              size: 900_000_000,
              hash: "",
              last_modified: undefined,
              mimetype: null,
              datastore_active: false,
            },
          ],
        },
      };
    }),
    getBytes: vi.fn(),
  };
}

/** Builds a ReadByteRange mock returning `text` encoded as UTF-8 bytes. */
export function createReadByteRange(text: string): ReadByteRange {
  return vi.fn(async () => {
    return new TextEncoder().encode(text);
  });
}

/** A `ReadByteRange` that fails the way a file host does. */
export function createFailingByteRange(error: Error): ReadByteRange {
  return vi.fn(async () => {
    throw error;
  });
}

/** An HttpClient whose `package_show` request fails. */
export function createFailingCkanHttp(error: Error): OpenDataHttp {
  return {
    get: vi.fn(async () => {
      throw error;
    }),
    getBytes: vi.fn(),
  };
}

/** Builds an HTTP status error for GET failure mapping tests. */
export function makeStatusError(status: number): HttpClientError {
  return new HttpClientError({ kind: "status", method: "GET", status });
}

/** An HttpClient that answers an OData request with this JSON body. */
export function createODataHttp(body: unknown): OpenDataHttp {
  return {
    get: vi.fn(async () => {
      return body;
    }),
    getBytes: vi.fn(),
  };
}

/** An HttpClient whose Socrata CSV export answers with `csvText`. */
export function createSocrataHttp(csvText: string): OpenDataHttp {
  return {
    get: vi.fn(),
    getBytes: vi.fn(async () => {
      return new TextEncoder().encode(csvText) as Uint8Array<ArrayBuffer>;
    }),
  };
}

/** A CSV with a header and `numRows` one-column rows. */
export function buildCsvWithRows(numRows: number): string {
  return (
    [
      "id",
      ...Array.from({ length: numRows }, (_, idx) => {
        return String(idx);
      }),
    ].join("\n") + "\n"
  );
}

/** The failure code a sample attempt rejected with. */
export async function readFailureCode(
  attempt: Promise<unknown>,
): Promise<OpenDataAcquisitionFailureCode | undefined> {
  const caught = await attempt.then(
    () => {
      return undefined;
    },
    (error: unknown) => {
      return error;
    },
  );
  return OpenDataAcquisitionFailedError.is(caught)
    ? caught.failure.code
    : undefined;
}
