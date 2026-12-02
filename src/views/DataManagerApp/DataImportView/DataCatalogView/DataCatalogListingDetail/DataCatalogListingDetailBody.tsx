import { clsx } from "clsx";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail.module.css";
import { DataCatalogListingDetailFactsRail } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetailFactsRail";
import { DataCatalogListingDetailMain } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetailMain";
import type { DataCatalogDrive } from "$/models/data-catalog-listings/DataCatalogDrive/DataCatalogDrive";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { DataCatalogRelationColumn } from "$/models/data-catalog-listings/DataCatalogRelationColumn/DataCatalogRelationColumn";
import type { ColumnTypeState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogListingColumns";
import type { CatalogListingPreviewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogListingPreview/useCatalogListingPreview";
import type { ReactNode } from "react";

type Props = {
  listing: DataCatalogListing.T;
  drive: DataCatalogDrive.T | undefined;
  columns: readonly DataCatalogRelationColumn.T[];
  columnTypeState: ColumnTypeState;
  isAddAllowed: boolean;
  onSelectTopic: (domain: string) => void;
  onAddKeyword: (tag: string) => void;
  preview: CatalogListingPreviewState;
  isExpanded: boolean;
  companions: readonly DataCatalogListing.ResolvedCompanion[];
  addingListingIds: ReadonlySet<DataCatalogListing.Id>;
  onSelectListing: (catalogListingId: DataCatalogListing.Id) => void;
  onAddCompanion: (companion: DataCatalogListing.ResolvedCompanion) => void;
};

/** Main layout of a listing detail: description, facts, columns, preview. */
export function DataCatalogListingDetailBody(props: Props): ReactNode {
  const { listing, isExpanded } = props;
  const factsRail = (
    <DataCatalogListingDetailFactsRail
      listing={listing}
      drive={props.drive}
      onSelectTopic={props.onSelectTopic}
      onAddKeyword={props.onAddKeyword}
    />
  );

  return (
    <div
      className={clsx(
        css.dataCatalogListingDetailLayout,
        isExpanded && css.dataCatalogListingDetailLayoutIsExpanded,
      )}
    >
      <DataCatalogListingDetailMain
        listing={listing}
        columns={props.columns}
        columnTypeState={props.columnTypeState}
        isAddAllowed={props.isAddAllowed}
        preview={props.preview}
        isExpanded={isExpanded}
        inlineFactsRail={isExpanded ? null : factsRail}
        companions={props.companions}
        addingListingIds={props.addingListingIds}
        onSelectListing={props.onSelectListing}
        onAddCompanion={props.onAddCompanion}
      />
      {isExpanded ? (
        <aside className={css.dataCatalogListingDetailRail}>{factsRail}</aside>
      ) : null}
    </div>
  );
}
