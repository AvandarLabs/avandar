import { Stack } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFilterRail.module.css";
import { DataCatalogFilterRailFoot } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFilterRailFoot";
import { DataCatalogPublisherFacets } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogPublisherFacets";
import { DataCatalogRefinementFacets } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogRefinementFacets";
import type {
  CatalogFacetOption,
  CatalogFacets,
  CatalogListingFilters,
} from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { ReactNode } from "react";

type Props = {
  filters: Readonly<CatalogListingFilters>;
  facets: Readonly<CatalogFacets>;

  /**
   * The keywords Keywords offers: the top keywords from `facets` until the
   * user searches there, then the keywords that search found.
   */
  keywordOptions: readonly CatalogFacetOption[];

  /** True while the counts beside the options are being worked out again. */
  isCountLoading: boolean;

  /** True while a search inside Keywords is still counting. */
  isKeywordCountLoading: boolean;
  onFiltersChange: (filters: CatalogListingFilters) => void;

  /** Called with what the user types into Keywords. */
  onKeywordSearchChange: (keywordSearch: string) => void;
};

/**
 * The catalog's filters: who published the data and what it is about, its
 * format, and how fresh it is. Every option carries the number of results it
 * would leave, so a user can see a dead end before walking into it. Search
 * lives on the tab row, beside Open data.
 */
export function DataCatalogFilterRail({
  filters,
  facets,
  keywordOptions,
  isCountLoading,
  isKeywordCountLoading,
  onFiltersChange,
  onKeywordSearchChange,
}: Props): ReactNode {
  return (
    <div className={css.dataCatalogFilterRail}>
      <Stack gap="lg" className={css.dataCatalogFilterRailBody}>
        <DataCatalogPublisherFacets
          filters={filters}
          facets={facets}
          keywordOptions={keywordOptions}
          isCountLoading={isCountLoading}
          isKeywordCountLoading={isKeywordCountLoading}
          onFiltersChange={onFiltersChange}
          onKeywordSearchChange={onKeywordSearchChange}
        />

        <DataCatalogRefinementFacets
          filters={filters}
          facets={facets}
          isCountLoading={isCountLoading}
          onFiltersChange={onFiltersChange}
        />
      </Stack>

      <DataCatalogFilterRailFoot />
    </div>
  );
}
