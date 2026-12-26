import { useLingui } from "@lingui/react/macro";
import { DataCatalogListingClient } from "@/clients/data-catalog-listings/DataCatalogListingClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { notifyDatasetAdded } from "@/views/DataManagerApp/DataImportView/DataCatalogView/notifyDatasetAdded/notifyDatasetAdded";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Returns a handler that resolves, inserts, and notifies for one companion. */
export function useAddCatalogCompanion(
  insertTracked: (
    listing: DataCatalogListing.T,
  ) => Promise<Dataset.T | undefined>,
): (companion: DataCatalogListing.ResolvedCompanion) => Promise<void> {
  const { t } = useLingui();

  return async (
    companion: DataCatalogListing.ResolvedCompanion,
  ): Promise<void> => {
    const { displayName } = companion;
    const listing = await DataCatalogListingClient.getById({
      id: companion.catalogListingId,
    }).catch((error: unknown) => {
      Logger.warn("Could not read a recommended catalog listing", {
        catalogListingId: companion.catalogListingId,
        error,
      });
      return undefined;
    });
    if (listing === undefined) {
      notifyError({
        title: t`Cannot add dataset`,
        message: t`We couldn't find "${displayName}" in the catalog. Try adding it again.`,
      });
      return;
    }
    const dataset = await insertTracked(listing);
    if (dataset !== undefined) {
      notifyDatasetAdded({
        title: t`Dataset added`,
        message: t`"${dataset.name}" is now in your workspace.`,
        recommendation: undefined,
      });
    }
  };
}
