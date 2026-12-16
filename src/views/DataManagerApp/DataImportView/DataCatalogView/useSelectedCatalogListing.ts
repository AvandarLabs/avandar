import { where } from "@avandar/utils";
import { useState } from "react";
import { DataCatalogDriveClient } from "@/clients/data-catalog-listings/DataCatalogDriveClient";
import { DataCatalogListingClient } from "@/clients/data-catalog-listings/DataCatalogListingClient";
import { DataCatalogRelationColumnClient } from "@/clients/data-catalog-listings/DataCatalogRelationColumnClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ColumnTypeVerifications } from "@/lib/openData/ColumnTypeVerifications";
import { isColumnTypeVerificationDue } from "@/lib/openData/verifyOpenDataColumnTypes/verifyOpenDataColumnTypes";
import { useCatalogListingCompanions } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogListingCompanions/useCatalogListingCompanions";
import { useCatalogListingPreview } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogListingPreview/useCatalogListingPreview";
import {
  useColumnTypeVerificationStatus,
  useVerifyColumnTypesOnDwell,
} from "@/views/DataManagerApp/DataImportView/DataCatalogView/useVerifyColumnTypesOnDwell/useVerifyColumnTypesOnDwell";
import type { DataCatalogDrive } from "$/models/data-catalog-listings/DataCatalogDrive/DataCatalogDrive";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { DataCatalogRelationColumn } from "$/models/data-catalog-listings/DataCatalogRelationColumn/DataCatalogRelationColumn";
import type { CatalogListingFilters } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { ColumnTypeState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogListingColumns";
import type { CatalogListingPreviewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogListingPreview/useCatalogListingPreview";
import type { Dispatch, SetStateAction } from "react";

/**
 * Whether the open listing's column types are known: `checking` while they
 * are unverified or stale and not known to have failed, `failed` when the
 * last verification on this page failed, otherwise `verified`.
 */
function _toColumnTypeState({
  listing,
  status,
}: Readonly<{
  listing: DataCatalogListing.T | undefined;
  status: ReturnType<typeof useColumnTypeVerificationStatus>;
}>): ColumnTypeState {
  if (status === "verifying") {
    return "checking";
  }
  if (listing === undefined || !isColumnTypeVerificationDue(listing)) {
    return "verified";
  }
  return status === "failed" ? "failed" : "checking";
}

type OpenedRecommendation = {
  catalogListingId: DataCatalogListing.Id;
  query: string;
  filters: CatalogListingFilters;
};

/** Selected listing record, drive, columns, preview, and companions. */
export type SelectedCatalogListingState = {
  selectedId: DataCatalogListing.Id | undefined;
  setSelectedId: Dispatch<SetStateAction<DataCatalogListing.Id | undefined>>;
  openRecommendation: (catalogListingId: DataCatalogListing.Id) => void;
  isSelectionShown: boolean;
  isLoadingSelectedListing: boolean;
  selectedListing: DataCatalogListing.T | undefined;
  selectedListingDrive: DataCatalogDrive.T | undefined;
  catalogListingColumns: readonly DataCatalogRelationColumn.T[];
  isLoadingCatalogColumns: boolean;
  columnTypeState: ColumnTypeState;
  selectedListingPreview: CatalogListingPreviewState;
  selectedListingCompanions: readonly DataCatalogListing.ResolvedCompanion[];
};

type IsSelectionVisibleOptions = {
  selectedId: DataCatalogListing.Id | undefined;
  openedRecommendation: OpenedRecommendation | undefined;
  displayedListings: readonly DataCatalogListing.SearchResult[];
  debouncedSearch: string;
  filters: CatalogListingFilters;
};

function _isSelectionVisible(options: IsSelectionVisibleOptions): boolean {
  const { selectedId, openedRecommendation } = options;
  if (selectedId === undefined) {
    return false;
  }
  const isOpenedRecommendationShown =
    openedRecommendation !== undefined &&
    openedRecommendation.catalogListingId === selectedId &&
    openedRecommendation.query === options.debouncedSearch &&
    openedRecommendation.filters === options.filters;
  return (
    isOpenedRecommendationShown ||
    options.displayedListings.some((listing) => {
      return listing.id === selectedId;
    })
  );
}

function useSelectedListingMetadata(
  selectedListing: DataCatalogListing.T | undefined,
): {
  selectedListingDrive: DataCatalogDrive.T | undefined;
  columnTypeState: ColumnTypeState;
  selectedListingPreview: CatalogListingPreviewState;
  selectedListingCompanions: readonly DataCatalogListing.ResolvedCompanion[];
} {
  const workspace = useCurrentWorkspace();
  const [selectedListingDrive] = DataCatalogDriveClient.useGetById({
    id: selectedListing?.driveId,
    useQueryOptions: { enabled: selectedListing?.driveId !== undefined },
  });
  useVerifyColumnTypesOnDwell({
    listing: selectedListing,
    coordinator: ColumnTypeVerifications,
  });
  const verificationStatus = useColumnTypeVerificationStatus({
    catalogListingId: selectedListing?.id,
    coordinator: ColumnTypeVerifications,
  });
  const selectedListingPreview = useCatalogListingPreview(selectedListing, {
    isRecheckingColumns: verificationStatus === "verifying",
  });
  const selectedListingCompanions = useCatalogListingCompanions({
    catalogListingId: selectedListing?.id,
    workspaceId: workspace.id,
  });

  return {
    selectedListingDrive,
    columnTypeState: _toColumnTypeState({
      listing: selectedListing,
      status: verificationStatus,
    }),
    selectedListingPreview,
    selectedListingCompanions,
  };
}

/** The relation columns of the selected listing, once one is selected. */
function useSelectedListingColumns(
  selectedId: DataCatalogListing.Id | undefined,
) {
  return DataCatalogRelationColumnClient.useGetAll({
    ...where("catalog_listing_id", "eq", selectedId),
    useQueryOptions: { enabled: selectedId !== undefined },
  });
}

/** Tracks the selected listing, its visibility, and its fetched details. */
export function useSelectedCatalogListing(input: {
  displayedListings: readonly DataCatalogListing.SearchResult[];
  debouncedSearch: string;
  filters: CatalogListingFilters;
}): SelectedCatalogListingState {
  const [selectedId, setSelectedId] = useState<
    DataCatalogListing.Id | undefined
  >();
  // A listing opened from another's recommendations stays shown until the
  // search or filters change, even when the results list omits it.
  const [openedRecommendation, setOpenedRecommendation] = useState<
    OpenedRecommendation | undefined
  >();
  const [catalogListingColumns = [], isLoadingCatalogColumns] =
    useSelectedListingColumns(selectedId);
  const isSelectionShown = _isSelectionVisible({
    selectedId,
    openedRecommendation,
    ...input,
  });
  const [fetchedListing, isLoadingSelectedListing] =
    DataCatalogListingClient.useGetById({
      id: selectedId,
      useQueryOptions: { enabled: selectedId !== undefined },
    });
  const selectedListing = isSelectionShown ? fetchedListing : undefined;
  const metadata = useSelectedListingMetadata(selectedListing);

  return {
    selectedId,
    setSelectedId,
    openRecommendation: (catalogListingId) => {
      setSelectedId(catalogListingId);
      setOpenedRecommendation({
        catalogListingId,
        query: input.debouncedSearch,
        filters: input.filters,
      });
    },
    isSelectionShown,
    isLoadingSelectedListing,
    selectedListing,
    catalogListingColumns,
    isLoadingCatalogColumns,
    ...metadata,
  };
}
