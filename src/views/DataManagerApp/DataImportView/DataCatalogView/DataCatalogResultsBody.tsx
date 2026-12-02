import { DataCatalogListingList } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/DataCatalogListingList";
import { DataCatalogLoadingSkeleton } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogLoadingSkeleton";
import { DataCatalogNoMatchesState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogNoMatchesState";
import type { DataCatalogViewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView.types";
import type { ReactNode } from "react";

type Props = {
  viewState: DataCatalogViewState;
  onClearFilters: () => void;
};

/** Loading skeletons, no-matches notice, or virtualized listing rows. */
export function DataCatalogResultsBody({
  viewState,
  onClearFilters,
}: Props): ReactNode {
  const { catalogSearch } = viewState;
  if (viewState.isLoadingCatalog) {
    return <DataCatalogLoadingSkeleton />;
  }
  if (viewState.hasNoMatches) {
    return (
      <DataCatalogNoMatchesState
        filters={viewState.filters}
        search={viewState.search}
        onClearFilters={onClearFilters}
        onClearSearch={() => {
          viewState.onSearchChange("");
        }}
      />
    );
  }
  return (
    <DataCatalogListingList
      displayedListings={catalogSearch.listings}
      totalCount={
        catalogSearch.isTotalCapped ? undefined : catalogSearch.totalCount
      }
      selectedId={viewState.isSelectionShown ? viewState.selectedId : undefined}
      onSelect={viewState.setSelectedId}
      hasNextPage={catalogSearch.hasNextPage}
      isFetchingNextPage={catalogSearch.isFetchingNextPage}
      fetchNextPage={catalogSearch.fetchNextPage}
    />
  );
}
