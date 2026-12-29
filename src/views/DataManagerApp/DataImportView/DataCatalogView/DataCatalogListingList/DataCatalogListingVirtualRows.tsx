import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/DataCatalogListingList.module.css";
import { DataCatalogListingRow } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/DataCatalogListingRow";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { Virtualizer } from "@tanstack/react-virtual";
import type { ReactNode } from "react";

type Props = {
  displayedListings: readonly DataCatalogListing.SearchResult[];
  rowVirtualizer: Virtualizer<HTMLDivElement, Element>;
  optionIdPrefix: string;
  totalCount: number | undefined;
  selectedId: string | undefined;
  clampedActiveIndex: number;
  onRowSelect: (rowIndex: number, id: DataCatalogListing.Id) => void;
};

/** Virtualized sizer container and visible catalog listing rows. */
export function DataCatalogListingVirtualRows(props: Props): ReactNode {
  return (
    <div
      className={css.dataCatalogListingListSizer}
      style={{ height: props.rowVirtualizer.getTotalSize() }}
    >
      {props.rowVirtualizer.getVirtualItems().map((virtualRow) => {
        const listing = props.displayedListings[virtualRow.index]!;
        return (
          <DataCatalogListingRow
            key={listing.id}
            listing={listing}
            optionId={`${props.optionIdPrefix}-${listing.id}`}
            rowIndex={virtualRow.index}
            rowStartPx={virtualRow.start}
            totalCount={props.totalCount}
            isSelected={listing.id === props.selectedId}
            isActive={virtualRow.index === props.clampedActiveIndex}
            measureElement={props.rowVirtualizer.measureElement}
            onRowClick={() => {
              props.onRowSelect(virtualRow.index, listing.id);
            }}
          />
        );
      })}
    </div>
  );
}
