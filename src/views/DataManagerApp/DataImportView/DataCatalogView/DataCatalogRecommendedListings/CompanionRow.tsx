import { Anchor } from "@mantine/core";
import { CompanionReason } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogRecommendedListings/CompanionReason";
import { CompanionStatus } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogRecommendedListings/CompanionStatus";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogRecommendedListings/DataCatalogRecommendedListings.module.css";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { ReactNode } from "react";

type Props = {
  companion: DataCatalogListing.ResolvedCompanion;
  isAddAllowed: boolean;
  isAdding: boolean;
  onSelectListing: (catalogListingId: DataCatalogListing.Id) => void;
  onAddCompanion: (companion: DataCatalogListing.ResolvedCompanion) => void;
};

/** One row in the recommended companion listings section. */
export function CompanionRow({
  companion,
  isAddAllowed,
  isAdding,
  onSelectListing,
  onAddCompanion,
}: Props): ReactNode {
  return (
    <li className={css.dataCatalogRecommendedListingsRow}>
      <div className={css.dataCatalogRecommendedListingsText}>
        <Anchor
          component="button"
          type="button"
          size="sm"
          className={css.dataCatalogRecommendedListingsName}
          onClick={() => {
            onSelectListing(companion.catalogListingId);
          }}
        >
          {companion.displayName}
        </Anchor>
        <CompanionReason companion={companion} />
      </div>
      <CompanionStatus
        companion={companion}
        isAddAllowed={isAddAllowed}
        isAdding={isAdding}
        onAddCompanion={onAddCompanion}
      />
    </li>
  );
}
