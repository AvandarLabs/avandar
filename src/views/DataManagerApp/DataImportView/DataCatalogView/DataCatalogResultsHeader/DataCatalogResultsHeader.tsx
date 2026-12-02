import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Group, Text } from "@mantine/core";
import { DataCatalogActiveFilterChips } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogResultsHeader/DataCatalogActiveFilterChips";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogResultsHeader/DataCatalogResultsHeader.module.css";
import { DataCatalogResultsToolbar } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogResultsHeader/DataCatalogResultsToolbar";
import type { CatalogSortBy } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { ReactNode } from "react";

/** One removable reminder of something narrowing the results. */
export type ActiveCatalogFilter = {
  key: string;
  label: string;
  onRemove: () => void;
};

type Props = {
  numResults: number;

  /**
   * Whether more datasets match than were counted, so `numResults` is a
   * floor rather than the count.
   */
  isNumResultsCapped: boolean;
  activeFilters: readonly ActiveCatalogFilter[];
  onClearAll: () => void;
  sortBy: CatalogSortBy;
  isSearching: boolean;
  onSortByChange: (sortBy: CatalogSortBy) => void;

  /**
   * Opens the filters when the rail is folded away. The button is only
   * shown where the rail is not, which the stylesheet decides.
   */
  onOpenFilters: () => void;
};

/**
 * The line that says how many datasets are in view. The count is announced
 * to screen readers as it changes.
 */
export function DataCatalogResultsHeader({
  numResults,
  isNumResultsCapped,
  activeFilters,
  onClearAll,
  sortBy,
  isSearching,
  onSortByChange,
  onOpenFilters,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const formattedNumResults = new Intl.NumberFormat(i18n.locale).format(
    numResults,
  );

  return (
    <div className={css.dataCatalogResultsHeader}>
      <Group justify="space-between" gap="xs">
        <Text
          component="h3"
          className={css.dataCatalogResultsHeaderCount}
          aria-live="polite"
        >
          {isNumResultsCapped ? (
            <Trans>{formattedNumResults}+ datasets</Trans>
          ) : (
            <Plural value={numResults} one="# dataset" other="# datasets" />
          )}
        </Text>
        <DataCatalogResultsToolbar
          numActiveFilters={activeFilters.length}
          sortBy={sortBy}
          isSearching={isSearching}
          onSortByChange={onSortByChange}
          onOpenFilters={onOpenFilters}
        />
      </Group>

      <DataCatalogActiveFilterChips
        activeFilters={activeFilters}
        onClearAll={onClearAll}
      />
    </div>
  );
}
