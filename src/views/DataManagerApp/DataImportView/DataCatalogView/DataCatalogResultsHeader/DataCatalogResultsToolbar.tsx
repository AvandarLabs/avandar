import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Select } from "@mantine/core";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogResultsHeader/DataCatalogResultsHeader.module.css";
import type { CatalogSortBy } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { ReactNode } from "react";

type Props = {
  numActiveFilters: number;
  sortBy: CatalogSortBy;
  isSearching: boolean;
  onSortByChange: (sortBy: CatalogSortBy) => void;
  onOpenFilters: () => void;
};

/** Filters drawer button and sort dropdown beside the results count. */
export function DataCatalogResultsToolbar(props: Readonly<Props>): ReactNode {
  const { sortBy, isSearching, onSortByChange, onOpenFilters } = props;
  const { t } = useLingui();
  const sortOptions = [
    ...(isSearching ? [{ value: "relevance", label: t`Best match` }] : []),
    { value: "updated", label: t`Recently updated` },
    { value: "name", label: t`Name` },
  ];

  return (
    <Group gap="xs" wrap="nowrap">
      <Button
        variant="default"
        size="xs"
        className={css.dataCatalogResultsHeaderFiltersButton}
        leftSection={<IconAdjustmentsHorizontal size={14} aria-hidden />}
        onClick={onOpenFilters}
      >
        {props.numActiveFilters > 0 ? (
          <Trans>Filters ({props.numActiveFilters})</Trans>
        ) : (
          <Trans>Filters</Trans>
        )}
      </Button>
      <Select
        size="xs"
        w={152}
        aria-label={t`Sort datasets by`}
        allowDeselect={false}
        data={sortOptions}
        value={sortBy}
        onChange={(value) => {
          if (value) {
            onSortByChange(value as CatalogSortBy);
          }
        }}
      />
    </Group>
  );
}
