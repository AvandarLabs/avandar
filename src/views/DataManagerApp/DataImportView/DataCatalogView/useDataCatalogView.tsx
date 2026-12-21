import { useState } from "react";
import { EMPTY_CATALOG_FACETS } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import { DataCatalogFilterRail } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFilterRail";
import { DataCatalogRequestButton } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogRequestButton";
import { useCatalogDetailProps } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogDetailProps";
import { useCatalogSearchState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogSearchState";
import { useSelectedCatalogListing } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useSelectedCatalogListing";
import type {
  DataCatalogViewProps,
  DataCatalogViewState,
} from "./DataCatalogView.types";
import type { CatalogSearchState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogSearchState";
import type { SelectedCatalogListingState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useSelectedCatalogListing";
import type { BoxProps } from "@mantine/core";
import type { Dispatch, SetStateAction } from "react";

function _pickSearchViewFields(
  searchState: CatalogSearchState,
): Pick<
  DataCatalogViewState,
  | "isCatalogEmpty"
  | "filters"
  | "setFilters"
  | "setChosenSortBy"
  | "isSearching"
  | "sortBy"
  | "catalogSearch"
  | "isLoadingCatalog"
  | "activeFilters"
  | "hasNoMatches"
  | "filterRail"
> {
  const isLoadingCatalog = searchState.catalogSearch.isLoading;
  return {
    isCatalogEmpty: searchState.isCatalogEmpty,
    filters: searchState.filters,
    setFilters: searchState.setFilters,
    setChosenSortBy: searchState.setChosenSortBy,
    isSearching: searchState.isSearching,
    sortBy: searchState.sortBy,
    catalogSearch: searchState.catalogSearch,
    isLoadingCatalog,
    activeFilters: searchState.activeFilters,
    hasNoMatches:
      !isLoadingCatalog && searchState.catalogSearch.listings.length === 0,
    filterRail: (
      <DataCatalogFilterRail
        filters={searchState.filters}
        facets={searchState.facets ?? EMPTY_CATALOG_FACETS}
        keywordOptions={searchState.keywordOptions}
        isCountLoading={searchState.isCountLoading}
        isKeywordCountLoading={searchState.isKeywordCountLoading}
        onFiltersChange={searchState.changeFilters}
        onKeywordSearchChange={searchState.onKeywordSearchChange}
      />
    ),
  };
}

type BuildViewStateInput = {
  search: string;
  onSearchChange: DataCatalogViewProps["onSearchChange"];
  className: string | undefined;
  boxProps: BoxProps;
  searchState: CatalogSearchState;
  selected: SelectedCatalogListingState;
  detailProps: DataCatalogViewState["detailProps"];
  isFilterDrawerOpen: boolean;
  setIsFilterDrawerOpen: Dispatch<SetStateAction<boolean>>;
  isDetailExpanded: boolean;
  setIsDetailExpanded: Dispatch<SetStateAction<boolean>>;
};

function _buildViewState(input: BuildViewStateInput): DataCatalogViewState {
  const { selected } = input;
  return {
    ..._pickSearchViewFields(input.searchState),
    requestDatasetButton: <DataCatalogRequestButton />,
    search: input.search,
    onSearchChange: input.onSearchChange,
    className: input.className,
    boxProps: input.boxProps,
    isFilterDrawerOpen: input.isFilterDrawerOpen,
    setIsFilterDrawerOpen: input.setIsFilterDrawerOpen,
    isDetailExpanded: input.isDetailExpanded,
    setIsDetailExpanded: input.setIsDetailExpanded,
    selectedId: selected.selectedId,
    setSelectedId: selected.setSelectedId,
    isSelectionShown: selected.isSelectionShown,
    isLoadingSelectedListing: selected.isLoadingSelectedListing,
    selectedListing: selected.selectedListing,
    detailProps: input.detailProps,
  };
}

/**
 * Browse the public open-data catalog, narrow it, inspect a dataset, and add
 * it to the current workspace. Postgres searches, filters, sorts, and counts
 * the catalog, and the results load a page at a time as the list scrolls.
 */
export function useDataCatalogView({
  isAddAllowed,
  search,
  onSearchChange,
  onCatalogEmptyChange,
  onSaveSuccess,
  className,
  ...boxProps
}: Readonly<DataCatalogViewProps>): DataCatalogViewState {
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [isDetailExpanded, setIsDetailExpanded] = useState(false);
  const searchState = useCatalogSearchState({ search, onCatalogEmptyChange });
  const selected = useSelectedCatalogListing({
    displayedListings: searchState.catalogSearch.listings,
    debouncedSearch: searchState.debouncedSearch,
    filters: searchState.filters,
  });
  const detailProps = useCatalogDetailProps({
    selected,
    filters: searchState.filters,
    changeFilters: searchState.changeFilters,
    setIsDetailExpanded,
    isAddAllowed,
    onSaveSuccess,
  });

  return _buildViewState({
    search,
    onSearchChange,
    className,
    boxProps,
    searchState,
    selected,
    detailProps,
    isFilterDrawerOpen,
    setIsFilterDrawerOpen,
    isDetailExpanded,
    setIsDetailExpanded,
  });
}
