import { Trans } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { hasActiveCatalogFilters } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView.module.css";
import type { CatalogListingFilters } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { ReactNode } from "react";

type Props = {
  filters: Readonly<CatalogListingFilters>;
  search: string;
  onClearFilters: () => void;
  onClearSearch: () => void;
};

/**
 * One message spanning results and detail rather than a "no matches" note
 * beside a "pick one" note: the second cannot be acted on, and two apologies
 * for one situation read as two situations.
 */
export function DataCatalogNoMatchesState({
  filters,
  search,
  onClearFilters,
  onClearSearch,
}: Props): ReactNode {
  return (
    <div className={css.dataCatalogViewNoMatches}>
      <Text size="sm" c="dimmed" ta="center" maw="42ch">
        <Trans>
          No datasets match your search and filters. Try fewer filters or
          different words.
        </Trans>
      </Text>
      <Group gap="xs" justify="center">
        {hasActiveCatalogFilters(filters) ? (
          <Button variant="default" size="xs" onClick={onClearFilters}>
            <Trans>Clear filters</Trans>
          </Button>
        ) : null}
        {search ? (
          <Button variant="default" size="xs" onClick={onClearSearch}>
            <Trans>Clear search</Trans>
          </Button>
        ) : null}
      </Group>
    </div>
  );
}
