import { Stack } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail.module.css";
import { DataCatalogListingDetailBody } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetailBody";
import { DataCatalogListingDetailFoot } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetailFoot";
import { DataCatalogListingDetailHeader } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetailHeader";
import { DataCatalogListingDetailIdle } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetailIdle";
import type { DataCatalogDrive } from "$/models/data-catalog-listings/DataCatalogDrive/DataCatalogDrive";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { DataCatalogRelationColumn } from "$/models/data-catalog-listings/DataCatalogRelationColumn/DataCatalogRelationColumn";
import type { ColumnTypeState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogListingColumns";
import type { CatalogListingPreviewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogListingPreview/useCatalogListingPreview";
import type { ReactNode } from "react";

type Props = {
  /** Selected catalog listing, or none when nothing is selected. */
  listing: DataCatalogListing.T | undefined;
  /**
   * The drive the selected listing came from, which names its organization
   * levels. Undefined while it loads or when the listing has no drive.
   */
  drive: DataCatalogDrive.T | undefined;
  /** The selected listing's columns, as stored. */
  columns: readonly DataCatalogRelationColumn.T[];
  /** Whether the selected listing's column types are confirmed yet. */
  columnTypeState: ColumnTypeState;
  /** When false, add is blocked (e.g. subscription limit). */
  isAddAllowed: boolean;
  /** True while the insert mutation is running. */
  isAdding: boolean;
  /**
   * True while "Add to workspace" waits for the listing's column types to
   * be confirmed before it saves.
   */
  isWaitingForColumnTypes: boolean;
  /**
   * True while loading `data_catalog_listings__relation_columns` for the
   * listing (or before the query runs). Add stays disabled until this is
   * false.
   */
  isLoadingColumnMetadata: boolean;
  /** Invoked when the user confirms adding the dataset to the workspace. */
  onAddToWorkspace: () => void;
  /**
   * Returns to the results. The button is only shown where the detail
   * replaces the list instead of sitting beside it, which the stylesheet
   * decides.
   */
  onBack: () => void;
  /** Narrows the catalog to one of the listing's topics. */
  onSelectTopic: (domain: string) => void;
  /** Narrows the catalog to one of the listing's keywords. */
  onAddKeyword: (tag: string) => void;
  /** The first rows of the listing's data. */
  preview: CatalogListingPreviewState;
  /**
   * True when the detail fills the full-screen modal: the facts move into a
   * rail beside the content, and the modal's header carries the title.
   */
  isExpanded?: boolean;
  /**
   * Opens the detail in full screen. The expand button is shown only when
   * this is set and the detail is not already expanded.
   */
  onExpand?: () => void;
  /** The listings recommended alongside this one, in display order. */
  companions: readonly DataCatalogListing.ResolvedCompanion[];
  /** The listings being added to the workspace right now. */
  addingListingIds: ReadonlySet<DataCatalogListing.Id>;
  /** Opens another listing in the catalog, as picking a result does. */
  onSelectListing: (catalogListingId: DataCatalogListing.Id) => void;
  /** Adds a recommended listing to the workspace. */
  onAddCompanion: (companion: DataCatalogListing.ResolvedCompanion) => void;
};

/**
 * Everything the catalog knows about one listing, and the one action on it.
 *
 * The add action sits in a foot that never scrolls, so it stays in reach
 * however long the column list runs. Values a user scans sit in the line
 * under the title, labelled facts sit in groups, and technical indexing
 * details wait behind a disclosure at the end.
 */
export function DataCatalogListingDetail(props: Props): ReactNode {
  const { listing, isExpanded = false } = props;
  if (!listing) {
    return <DataCatalogListingDetailIdle />;
  }

  return (
    <div className={css.dataCatalogListingDetail}>
      {/*
       * Keyed by listing so another listing opens scrolled to the top, with
       * its description, keywords, and technical details folded again.
       */}
      <Stack
        key={listing.id}
        gap="md"
        className={css.dataCatalogListingDetailBody}
      >
        <DataCatalogListingDetailHeader
          listing={listing}
          isExpanded={isExpanded}
          onBack={props.onBack}
          onExpand={props.onExpand}
        />
        <DataCatalogListingDetailBody
          {...props}
          listing={listing}
          isExpanded={isExpanded}
        />
      </Stack>

      <DataCatalogListingDetailFoot
        listing={listing}
        isAddAllowed={props.isAddAllowed}
        isAdding={props.isAdding}
        isWaitingForColumnTypes={props.isWaitingForColumnTypes}
        isLoadingColumnMetadata={props.isLoadingColumnMetadata}
        onAddToWorkspace={props.onAddToWorkspace}
      />
    </div>
  );
}
