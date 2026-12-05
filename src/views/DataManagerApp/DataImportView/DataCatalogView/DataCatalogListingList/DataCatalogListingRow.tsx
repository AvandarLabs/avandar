import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { clsx } from "clsx";
import { buildOrganizationLine } from "@/views/DataManagerApp/DataImportView/DataCatalogView/buildOrganizationLine/buildOrganizationLine";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/DataCatalogListingList.module.css";
import { DataCatalogListingName } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/DataCatalogListingName";
import { DataCatalogListingRowStatus } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/DataCatalogListingRowStatus";
import { formatCatalogListingDate } from "@/views/DataManagerApp/DataImportView/DataCatalogView/formatCatalogListingDate";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { ReactNode } from "react";

type Props = {
  listing: DataCatalogListing.SearchResult;
  optionId: string;
  rowIndex: number;
  rowStartPx: number;
  totalCount: number | undefined;
  isSelected: boolean;
  isActive: boolean;
  measureElement: (element: HTMLDivElement | null) => void;
  onRowClick: () => void;
};

/** One virtualized catalog listing option inside the results listbox. */
export function DataCatalogListingRow(props: Props): ReactNode {
  const { t } = useLingui();
  const { listing } = props;
  const updatedLabel =
    listing.lastUpdatedAt === undefined
      ? undefined
      : t`Updated ${formatCatalogListingDate(new Date(listing.lastUpdatedAt))}`;
  const factsLine = [
    buildOrganizationLine(listing),
    listing.fileFormat,
    updatedLabel,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      id={props.optionId}
      ref={props.measureElement}
      data-index={props.rowIndex}
      role="option"
      aria-selected={props.isSelected}
      // -1 tells assistive tech the list's size is unknown.
      aria-setsize={props.totalCount ?? -1}
      aria-posinset={props.rowIndex + 1}
      className={clsx(
        css.dataCatalogListingListRow,
        props.isSelected && css.dataCatalogListingListRowSelected,
        props.isActive && css.dataCatalogListingListRowActive,
      )}
      style={{ transform: `translateY(${props.rowStartPx}px)` }}
      onClick={props.onRowClick}
    >
      <DataCatalogListingName
        name={listing.displayName}
        isSelected={props.isSelected}
      />
      <Text c="dimmed" className={css.dataCatalogListingListFacts} size="xs">
        {factsLine}
      </Text>
      <DataCatalogListingRowStatus
        isWorkspaceLoadable={listing.isWorkspaceLoadable}
        isInvalid={listing.isInvalid}
      />
    </div>
  );
}
