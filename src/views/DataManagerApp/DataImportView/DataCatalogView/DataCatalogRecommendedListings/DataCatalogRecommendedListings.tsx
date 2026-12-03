import { Trans, useLingui } from "@lingui/react/macro";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { CompanionRow } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogRecommendedListings/CompanionRow";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogRecommendedListings/DataCatalogRecommendedListings.module.css";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { ReactNode } from "react";

type Props = {
  /** The listings recommended alongside the open one, in display order. */
  companions: readonly DataCatalogListing.ResolvedCompanion[];
  /** When false, adding is blocked (e.g. subscription limit). */
  isAddAllowed: boolean;
  /** The listings being added to the workspace right now. */
  addingListingIds: ReadonlySet<DataCatalogListing.Id>;
  /** Opens a companion in the catalog, as picking a search result does. */
  onSelectListing: (catalogListingId: DataCatalogListing.Id) => void;
  /** Adds a companion to the workspace. */
  onAddCompanion: (companion: DataCatalogListing.ResolvedCompanion) => void;
};

/**
 * The listings usually added with the open one, such as the list that names
 * the country codes an indicator holds. Each row says why it is recommended
 * and whether the workspace has it, and offers to add it when it can be.
 * Nothing renders when no recommendation resolves to a listing.
 */
export function DataCatalogRecommendedListings({
  companions,
  isAddAllowed,
  addingListingIds,
  onSelectListing,
  onAddCompanion,
}: Props): ReactNode {
  const { t } = useLingui();
  if (companions.length === 0) {
    return null;
  }
  return (
    <AppViewSection
      title={<Trans>Recommended with this dataset</Trans>}
      meta={t`${companions.length}`}
    >
      <ul className={css.dataCatalogRecommendedListings}>
        {companions.map((companion) => {
          return (
            <CompanionRow
              key={companion.catalogListingId}
              companion={companion}
              isAddAllowed={isAddAllowed}
              isAdding={addingListingIds.has(companion.catalogListingId)}
              onSelectListing={onSelectListing}
              onAddCompanion={onAddCompanion}
            />
          );
        })}
      </ul>
    </AppViewSection>
  );
}
