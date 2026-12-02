import { useLingui } from "@lingui/react/macro";
import { DataCatalogFacetSelect } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFacetSelect";
import type {
  CatalogFacetOption,
  CatalogFacets,
  CatalogListingFilters,
} from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { ReactNode } from "react";

type Props = {
  filters: Readonly<CatalogListingFilters>;
  facets: Readonly<CatalogFacets>;
  keywordOptions: readonly CatalogFacetOption[];
  isCountLoading: boolean;
  isKeywordCountLoading: boolean;
  onFiltersChange: (filters: CatalogListingFilters) => void;
  onKeywordSearchChange: (keywordSearch: string) => void;
};

/** Topic and keyword facets in the filter rail. */
export function DataCatalogTopicFacets(props: Props): ReactNode {
  const { filters, facets, isCountLoading, onFiltersChange } = props;
  const { t } = useLingui();

  return (
    <>
      <DataCatalogFacetSelect
        label={t`Topic`}
        placeholder={t`All topics`}
        options={facets.domains}
        chosenValues={filters.domains}
        emptyPlaceholder={t`No topics`}
        isCountLoading={isCountLoading}
        onChange={(domains) => {
          onFiltersChange({ ...filters, domains });
        }}
      />

      <DataCatalogFacetSelect
        label={t`Keywords`}
        placeholder={t`All keywords`}
        options={props.keywordOptions}
        chosenValues={filters.tags}
        emptyPlaceholder={t`No keywords`}
        isCountLoading={isCountLoading || props.isKeywordCountLoading}
        onSearchChange={props.onKeywordSearchChange}
        onChange={(tags) => {
          onFiltersChange({ ...filters, tags });
        }}
      />
    </>
  );
}
