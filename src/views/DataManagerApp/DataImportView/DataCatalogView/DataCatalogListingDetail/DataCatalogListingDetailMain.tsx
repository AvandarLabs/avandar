import { Stack } from "@mantine/core";
import { DataCatalogListingColumns } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogListingColumns";
import { DataCatalogListingDescription } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDescription";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail.module.css";
import { DataCatalogListingDetailPreview } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetailPreview";
import { DataCatalogTechnicalDetails } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogTechnicalDetails";
import { DataCatalogRecommendedListings } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogRecommendedListings/DataCatalogRecommendedListings";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { DataCatalogRelationColumn } from "$/models/data-catalog-listings/DataCatalogRelationColumn/DataCatalogRelationColumn";
import type { ColumnTypeState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogListingColumns";
import type { CatalogListingPreviewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogListingPreview/useCatalogListingPreview";
import type { ReactNode } from "react";

type Props = {
  listing: DataCatalogListing.T;
  columns: readonly DataCatalogRelationColumn.T[];
  columnTypeState: ColumnTypeState;
  isAddAllowed: boolean;
  preview: CatalogListingPreviewState;
  isExpanded: boolean;
  inlineFactsRail: ReactNode;
  companions: readonly DataCatalogListing.ResolvedCompanion[];
  addingListingIds: ReadonlySet<DataCatalogListing.Id>;
  onSelectListing: (catalogListingId: DataCatalogListing.Id) => void;
  onAddCompanion: (companion: DataCatalogListing.ResolvedCompanion) => void;
};

/** Primary content column of a catalog listing detail view. */
export function DataCatalogListingDetailMain(props: Props): ReactNode {
  const { listing, isExpanded } = props;
  return (
    <Stack
      gap={isExpanded ? "xl" : "md"}
      className={css.dataCatalogListingDetailMain}
    >
      {listing.description ? (
        <DataCatalogListingDescription
          description={listing.description}
          isExpanded={isExpanded}
        />
      ) : null}
      {props.inlineFactsRail}
      <DataCatalogListingColumns
        columns={props.columns}
        columnTypeState={props.columnTypeState}
      />
      <DataCatalogRecommendedListings
        companions={props.companions}
        isAddAllowed={props.isAddAllowed}
        addingListingIds={props.addingListingIds}
        onSelectListing={props.onSelectListing}
        onAddCompanion={props.onAddCompanion}
      />
      <DataCatalogListingDetailPreview
        preview={props.preview}
        isExpanded={isExpanded}
      />
      <DataCatalogTechnicalDetails listing={listing} />
    </Stack>
  );
}
