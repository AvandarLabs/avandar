import { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import { DataCatalogInvalidNotice } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogInvalidNotice/DataCatalogInvalidNotice";
import { DataCatalogUnsupportedNotice } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogUnsupportedNotice/DataCatalogUnsupportedNotice";
import type { ReactNode } from "react";

type Props = {
  listing: DataCatalogListing.T;
};

/** Unsupported or invalid dataset notices shown below the listing heading. */
export function DataCatalogListingDetailNotices({ listing }: Props): ReactNode {
  return (
    <>
      {!listing.isWorkspaceLoadable ? (
        <DataCatalogUnsupportedNotice
          serviceName={listing.organization1Name}
          sourceUrl={listing.sourceUrl}
          hasNoRows={DataCatalogListing.getMetadataRowCount(listing) === 0}
        />
      ) : null}

      {listing.isWorkspaceLoadable &&
      listing.isInvalid &&
      listing.invalidDatasetReason ? (
        <DataCatalogInvalidNotice
          serviceName={
            listing.externalServiceName ?? listing.organization1Name
          }
          reason={listing.invalidDatasetReason}
        />
      ) : null}
    </>
  );
}
