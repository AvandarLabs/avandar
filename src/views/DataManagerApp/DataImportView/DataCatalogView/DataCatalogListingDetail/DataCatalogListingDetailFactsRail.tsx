import { AppViewRail } from "@/components/layouts/AppView/AppViewRail/AppViewRail";
import { DataCatalogAboutGroup } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogAboutGroup";
import { DataCatalogPublishedByGroup } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogPublishedByGroup";
import { DataCatalogSourceGroup } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogSourceGroup";
import type { DataCatalogDrive } from "$/models/data-catalog-listings/DataCatalogDrive/DataCatalogDrive";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { ReactNode } from "react";

type Props = {
  listing: DataCatalogListing.T;
  drive: DataCatalogDrive.T | undefined;
  onSelectTopic: (domain: string) => void;
  onAddKeyword: (tag: string) => void;
};

/** Published-by, About, and Source fact groups for a catalog listing. */
export function DataCatalogListingDetailFactsRail({
  listing,
  drive,
  onSelectTopic,
  onAddKeyword,
}: Props): ReactNode {
  return (
    <AppViewRail>
      <DataCatalogPublishedByGroup listing={listing} drive={drive} />
      <DataCatalogAboutGroup
        listing={listing}
        onSelectTopic={onSelectTopic}
        onAddKeyword={onAddKeyword}
      />
      <DataCatalogSourceGroup listing={listing} />
    </AppViewRail>
  );
}
