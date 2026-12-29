import { createElement } from "react";
import { vi } from "vitest";
import { render, screen } from "@/test-utils";
import { DataCatalogListingDetail } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail";
import type { DataCatalogDrive } from "$/models/data-catalog-listings/DataCatalogDrive/DataCatalogDrive";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { CatalogListingPreviewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogListingPreview/useCatalogListingPreview";
import type { ReactElement } from "react";

/** Seeded NYC drive fixture naming City and Agency organization levels. */
export const NYC_DRIVE: DataCatalogDrive.T = {
  id: "drive-nyc" as DataCatalogDrive.Id,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  pipelineName: "socrata",
  driveKey: "https://data.cityofnewyork.us",
  organization1Label: "City",
  organization2Label: "Agency",
  organization3Label: undefined,
  organization4Label: undefined,
};

const DEFAULT_LISTING: DataCatalogListing.T = {
  id: "listing-fhv" as DataCatalogListing.Id,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  dateOfLastSync: undefined,
  dateOfLastUpdate: undefined,
  coverageStartDate: undefined,
  coverageEndDate: undefined,
  parquetFileName: undefined,
  displayName: "Active For-Hire Vehicles (FHV)",
  pipelineName: undefined,
  pipelineRunId: undefined,
  organization1Name: "City of New York",
  externalServiceName: undefined,
  externalDatasetId: undefined,
  sourceUrl: undefined,
  canonicalUrls: undefined,
  license: undefined,
  updateFrequency: undefined,
  description: undefined,
  notes: undefined,
  metadata: undefined,
  accessKind: "api_resource",
  apiService: undefined,
  apiBaseUrl: undefined,
  apiResourceId: undefined,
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
};

/**
 * A listing with nothing optional set, so each test turns on only the
 * metadata it is about.
 */
export function createListing(
  overrides: Partial<DataCatalogListing.T> = {},
): DataCatalogListing.T {
  return { ...DEFAULT_LISTING, ...overrides };
}

/** Options accepted by buildDetail and renderDetail test helpers. */
export type DetailOptions = {
  listing: DataCatalogListing.T;
  drive?: DataCatalogDrive.T;
  onSelectTopic?: (domain: string) => void;
  onAddKeyword?: (tag: string) => void;
  preview?: CatalogListingPreviewState;
  isExpanded?: boolean;
  onExpand?: () => void;
  companions?: readonly DataCatalogListing.ResolvedCompanion[];
};

const NO_PREVIEW: CatalogListingPreviewState = {
  preview: undefined,
  isLoading: false,
  isError: false,
  isAvailable: false,
};

/** Builds a DataCatalogListingDetail React element with sensible defaults. */
export function buildDetail(options: DetailOptions): ReactElement {
  return createElement(DataCatalogListingDetail, {
    listing: options.listing,
    drive: options.drive,
    columns: [],
    columnTypeState: "verified",
    isAddAllowed: true,
    isAdding: false,
    isWaitingForColumnTypes: false,
    isLoadingColumnMetadata: false,
    onAddToWorkspace: vi.fn(),
    onBack: vi.fn(),
    onSelectTopic: options.onSelectTopic ?? vi.fn(),
    onAddKeyword: options.onAddKeyword ?? vi.fn(),
    preview: options.preview ?? NO_PREVIEW,
    isExpanded: options.isExpanded,
    onExpand: options.onExpand,
    companions: options.companions ?? [],
    addingListingIds: new Set<DataCatalogListing.Id>(),
    onSelectListing: vi.fn(),
    onAddCompanion: vi.fn(),
  });
}

/** Renders DataCatalogListingDetail with sensible test defaults. */
export function renderDetail(
  options: DetailOptions,
): ReturnType<typeof render> {
  return render(buildDetail(options));
}

/** The value a fact shows beside the given label. */
export function getFactValue(label: string): string | null | undefined {
  return screen.getByText(label, { selector: "dt" }).nextElementSibling
    ?.textContent;
}
