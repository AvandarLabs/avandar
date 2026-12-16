import { useDebouncedValue } from "@mantine/hooks";
import { useEffect, useState } from "react";
import {
  EMPTY_CATALOG_FACETS,
  EMPTY_CATALOG_LISTING_FILTERS,
  resolveCatalogSortBy,
  settleCatalogListingFilters,
} from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import { useActiveCatalogFilters } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useActiveCatalogFilters/useActiveCatalogFilters";
import { useDataCatalogFacets } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useDataCatalogSearch/useDataCatalogFacets";
import { useDataCatalogKeywordOptions } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useDataCatalogSearch/useDataCatalogKeywordOptions";
import { useDataCatalogSearch } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useDataCatalogSearch/useDataCatalogSearch";
import type {
  CatalogFacetOption,
  CatalogFacets,
  CatalogListingFilters,
  CatalogSortBy,
} from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { Dispatch, SetStateAction } from "react";

type UseCatalogSearchStateInput = {
  search: string;
  onCatalogEmptyChange?: (isCatalogEmpty: boolean) => void;
};

/** Search, filter, facet, and sort state for DataCatalogView. */
export type CatalogSearchState = {
  filters: CatalogListingFilters;
  setFilters: Dispatch<SetStateAction<CatalogListingFilters>>;
  changeFilters: (nextFilters: CatalogListingFilters) => void;
  setChosenSortBy: Dispatch<SetStateAction<CatalogSortBy | undefined>>;
  debouncedSearch: string;
  isSearching: boolean;
  sortBy: CatalogSortBy;
  catalogSearch: ReturnType<typeof useDataCatalogSearch>;
  facets: CatalogFacets | undefined;
  isCountLoading: boolean;
  isCatalogEmpty: boolean;
  keywordOptions: readonly CatalogFacetOption[];
  isKeywordCountLoading: boolean;
  onKeywordSearchChange: (keywordSearch: string) => void;
  activeFilters: ReturnType<typeof useActiveCatalogFilters>;
};

type UseCatalogFacetsAndKeywordsResult = {
  facets: CatalogFacets | undefined;
  isCountLoading: boolean;
  isCatalogEmpty: boolean;
  keywordOptions: readonly CatalogFacetOption[];
  isKeywordCountLoading: boolean;
  onKeywordSearchChange: (keywordSearch: string) => void;
};

function useCatalogFacetsAndKeywords(options: {
  debouncedSearch: string;
  filters: CatalogListingFilters;
  onCatalogEmptyChange?: (isCatalogEmpty: boolean) => void;
}): UseCatalogFacetsAndKeywordsResult {
  const { debouncedSearch, filters, onCatalogEmptyChange } = options;
  const { facets, isCountLoading } = useDataCatalogFacets({
    query: debouncedSearch,
    filters,
  });
  const isCatalogEmpty =
    facets !== undefined && facets.numCatalogListings === 0;
  useEffect(() => {
    onCatalogEmptyChange?.(isCatalogEmpty);
  }, [isCatalogEmpty, onCatalogEmptyChange]);
  const keywordState = useDataCatalogKeywordOptions({
    query: debouncedSearch,
    filters,
    topKeywords: facets?.tags ?? EMPTY_CATALOG_FACETS.tags,
  });
  return { facets, isCountLoading, isCatalogEmpty, ...keywordState };
}

/** Owns search debouncing, filters, facets, sort order, and active chips. */
export function useCatalogSearchState({
  search,
  onCatalogEmptyChange,
}: UseCatalogSearchStateInput): CatalogSearchState {
  const [filters, setFilters] = useState<CatalogListingFilters>(
    EMPTY_CATALOG_LISTING_FILTERS,
  );
  const [chosenSortBy, setChosenSortBy] = useState<CatalogSortBy>();
  const [debouncedSearch] = useDebouncedValue(search.trim(), 150);
  const isSearching = debouncedSearch !== "";
  const sortBy = resolveCatalogSortBy({ chosenSortBy, isSearching });
  const catalogSearch = useDataCatalogSearch({
    query: debouncedSearch,
    filters,
    sortBy,
  });
  const facetState = useCatalogFacetsAndKeywords({
    debouncedSearch,
    filters,
    onCatalogEmptyChange,
  });
  const changeFilters = (nextFilters: CatalogListingFilters): void => {
    setFilters(settleCatalogListingFilters(nextFilters));
  };
  const activeFilters = useActiveCatalogFilters({
    filters,
    onFiltersChange: changeFilters,
  });

  return {
    filters,
    setFilters,
    changeFilters,
    setChosenSortBy,
    debouncedSearch,
    isSearching,
    sortBy,
    catalogSearch,
    activeFilters,
    ...facetState,
  };
}
