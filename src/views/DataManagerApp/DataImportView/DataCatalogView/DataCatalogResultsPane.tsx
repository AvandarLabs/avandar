import { useLingui } from "@lingui/react/macro";
import { EMPTY_CATALOG_LISTING_FILTERS } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import { DataCatalogResultsBody } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogResultsBody";
import { DataCatalogResultsHeader } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogResultsHeader/DataCatalogResultsHeader";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView.module.css";
import type { DataCatalogViewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView.types";
import type { ReactNode } from "react";

type Props = {
  viewState: DataCatalogViewState;
};

/** Middle pane showing results count, skeletons, empty state, or list. */
export function DataCatalogResultsPane({ viewState }: Props): ReactNode {
  const { t } = useLingui();
  const { catalogSearch } = viewState;
  const onClearFilters = (): void => {
    viewState.setFilters(EMPTY_CATALOG_LISTING_FILTERS);
  };

  return (
    <section className={css.dataCatalogViewResults} aria-label={t`Results`}>
      <DataCatalogResultsHeader
        numResults={catalogSearch.totalCount}
        isNumResultsCapped={catalogSearch.isTotalCapped}
        activeFilters={viewState.activeFilters}
        onClearAll={onClearFilters}
        sortBy={viewState.sortBy}
        isSearching={viewState.isSearching}
        onSortByChange={viewState.setChosenSortBy}
        onOpenFilters={() => {
          viewState.setIsFilterDrawerOpen(true);
        }}
      />
      <DataCatalogResultsBody
        viewState={viewState}
        onClearFilters={onClearFilters}
      />
    </section>
  );
}
