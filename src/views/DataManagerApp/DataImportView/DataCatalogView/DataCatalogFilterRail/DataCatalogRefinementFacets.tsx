import { useLingui } from "@lingui/react/macro";
import { Switch } from "@mantine/core";
import { DataCatalogFacetSelect } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFacetSelect";
import { DataCatalogUpdatedWithinSelect } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogUpdatedWithinSelect";
import type {
  CatalogFacets,
  CatalogListingFilters,
} from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { ReactNode } from "react";

type Props = {
  filters: Readonly<CatalogListingFilters>;
  facets: Readonly<CatalogFacets>;
  isCountLoading: boolean;
  onFiltersChange: (filters: CatalogListingFilters) => void;
};

/** Format, freshness, and loadability controls in the filter rail. */
export function DataCatalogRefinementFacets(props: Props): ReactNode {
  const { filters, facets, isCountLoading, onFiltersChange } = props;
  const { t } = useLingui();
  const hiddenDescription =
    filters.isLoadableOnly && (facets.numUnloadable ?? 0) > 0
      ? t`${facets.numUnloadable} hidden`
      : undefined;

  return (
    <>
      <DataCatalogFacetSelect
        label={t`Format`}
        placeholder={t`All formats`}
        options={facets.formats}
        chosenValues={filters.formats}
        emptyPlaceholder={t`No formats`}
        isCountLoading={isCountLoading}
        onChange={(formats) => {
          onFiltersChange({ ...filters, formats });
        }}
      />

      <DataCatalogUpdatedWithinSelect
        value={filters.updatedWithin}
        counts={facets.updatedWithin}
        isCountLoading={isCountLoading}
        onChange={(updatedWithin) => {
          onFiltersChange({ ...filters, updatedWithin });
        }}
      />

      <Switch
        size="xs"
        checked={filters.isLoadableOnly}
        onChange={(event) => {
          onFiltersChange({
            ...filters,
            isLoadableOnly: event.currentTarget.checked,
          });
        }}
        label={t`Hide datasets that can't be loaded`}
        description={hiddenDescription}
      />
    </>
  );
}
