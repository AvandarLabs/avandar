import { useLingui } from "@lingui/react/macro";
import { DataCatalogFacetSelect } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFacetSelect";
import { DataCatalogOrganization2Facet } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogOrganization2Facet";
import { DataCatalogTopicFacets } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogTopicFacets";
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

/** Publisher, agency, topic, and keyword facets in the filter rail. */
export function DataCatalogPublisherFacets(props: Props): ReactNode {
  const { filters, facets, isCountLoading, onFiltersChange } = props;
  const { t } = useLingui();

  return (
    <>
      <DataCatalogFacetSelect
        label={t`Publisher`}
        placeholder={t`All publishers`}
        options={facets.sources}
        chosenValues={filters.sources}
        emptyPlaceholder={t`No publishers`}
        isCountLoading={isCountLoading}
        onChange={(sources) => {
          onFiltersChange({ ...filters, sources });
        }}
      />

      <DataCatalogOrganization2Facet
        isPublisherChosen={filters.sources.length > 0}
        labels={facets.organization2Labels}
        options={facets.organization2}
        chosenValues={filters.organization2Names}
        isCountLoading={isCountLoading}
        onChange={(organization2Names) => {
          onFiltersChange({ ...filters, organization2Names });
        }}
      />

      <DataCatalogTopicFacets {...props} />
    </>
  );
}
