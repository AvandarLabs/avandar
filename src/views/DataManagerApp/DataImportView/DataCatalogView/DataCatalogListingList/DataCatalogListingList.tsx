import { useLingui } from "@lingui/react/macro";
import { Loader } from "@mantine/core";
import { useId } from "@mantine/hooks";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/DataCatalogListingList.module.css";
import { DataCatalogListingVirtualRows } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/DataCatalogListingVirtualRows";
import { useCatalogListingListVirtualizer } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/useCatalogListingListVirtualizer";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { ReactNode } from "react";

type Props = {
  /** Every result page loaded so far, in the order search sorted them. */
  displayedListings: readonly DataCatalogListing.SearchResult[];
  /**
   * How many listings the search and filters match, loaded or not, or
   * undefined when more match than were counted.
   */
  totalCount: number | undefined;
  /** Currently highlighted catalog listing id. */
  selectedId: string | undefined;
  /** Called when the user picks a row. */
  onSelect: (id: DataCatalogListing.Id) => void;
  /** Whether another page of results remains to load. */
  hasNextPage: boolean;
  /** Whether the next page is loading now. */
  isFetchingNextPage: boolean;
  /** Loads the next page of results. */
  fetchNextPage: () => unknown;
};

/**
 * The catalog's results as one keyboard listbox. Only the rows in view are
 * rendered, and the next page loads as the last loaded row scrolls into view,
 * so a catalog of thousands scrolls as lightly as one of thirty.
 *
 * Arrow keys move the active row and Enter selects it, following the ARIA
 * listbox pattern: the list is one tab stop, not one per row. Each row reads
 * name first, then where the data comes from, its format, and when it last
 * changed, because for most listings those facts are all the catalog has.
 */
export function DataCatalogListingList(props: Props): ReactNode {
  const { t } = useLingui();
  const optionIdPrefix = useId();
  const list = useCatalogListingListVirtualizer(props);
  const activeDescendantId = list.activeListing
    ? `${optionIdPrefix}-${list.activeListing.id}`
    : undefined;

  return (
    <div
      ref={list.scrollerRef}
      role="listbox"
      tabIndex={0}
      aria-label={t`Open datasets`}
      aria-activedescendant={activeDescendantId}
      className={css.dataCatalogListingList}
      onKeyDown={list.onKeyDown}
    >
      <DataCatalogListingVirtualRows
        displayedListings={props.displayedListings}
        rowVirtualizer={list.rowVirtualizer}
        optionIdPrefix={optionIdPrefix}
        totalCount={props.totalCount}
        selectedId={props.selectedId}
        clampedActiveIndex={list.clampedActiveIndex}
        onRowSelect={(rowIndex, id) => {
          list.setActiveIndex(rowIndex);
          props.onSelect(id);
        }}
      />
      {props.isFetchingNextPage ? (
        <div className={css.dataCatalogListingListMoreLoader}>
          <Loader size="xs" aria-label={t`Loading more datasets`} />
        </div>
      ) : null}
    </div>
  );
}
