import { useLingui } from "@lingui/react/macro";
import { DataCatalogListingClient } from "@/clients/data-catalog-listings/DataCatalogListingClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { Logger } from "@/utils/Logger";
import { getCompanionsToRecommend } from "@/views/DataManagerApp/DataImportView/DataCatalogView/getCompanionsToRecommend/getCompanionsToRecommend";
import { notifyDatasetAdded } from "@/views/DataManagerApp/DataImportView/DataCatalogView/notifyDatasetAdded/notifyDatasetAdded";
import { useAddCatalogCompanion } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useAddCatalogListing/useAddCatalogCompanion";
import { useInsertCatalogListing } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useAddCatalogListing/useInsertCatalogListing";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Adds catalog listings to the current workspace. */
type CatalogListingAdder = {
  /** The listings being added right now, from reading columns to saving. */
  addingListingIds: ReadonlySet<DataCatalogListing.Id>;
  /**
   * The listing whose add is waiting for its column types to be verified
   * before it saves.
   */
  waitingToAddListingId: DataCatalogListing.Id | undefined;
  /**
   * Adds a listing the user picked, then says so, offering to add the
   * listings recommended with it that the workspace does not have yet.
   * Resolves with the new dataset, or undefined when it was not added.
   */
  addListing: (listing: DataCatalogListing.T) => Promise<Dataset.T | undefined>;
  /** Adds a listing recommended with another, and says so. */
  addCompanion: (companion: DataCatalogListing.ResolvedCompanion) => void;
};

/**
 * The companions to offer once `catalogListingId` is added. A failure to
 * read them costs only the offer, so it reads as none.
 */
async function _readCompanionsToRecommend({
  catalogListingId,
  workspaceId,
}: Readonly<{
  catalogListingId: DataCatalogListing.Id;
  workspaceId: Workspace.Id;
}>): Promise<DataCatalogListing.ResolvedCompanion[]> {
  try {
    return getCompanionsToRecommend(
      await DataCatalogListingClient.getCompanions({
        catalogListingId,
        workspaceId,
      }),
    );
  } catch (error) {
    Logger.warn("Could not read a catalog listing's companions", {
      catalogListingId,
      error,
    });
    return [];
  }
}

async function _addCompanionsInTurn({
  companions,
  addCompanion,
}: Readonly<{
  companions: readonly DataCatalogListing.ResolvedCompanion[];
  addCompanion: (
    companion: DataCatalogListing.ResolvedCompanion,
  ) => Promise<void>;
}>): Promise<void> {
  for (const companion of companions) {
    await addCompanion(companion);
  }
}

function _formatCompanionNames(
  companions: readonly DataCatalogListing.ResolvedCompanion[],
): string {
  return companions
    .map((companion) => {
      return companion.displayName;
    })
    .join(", ");
}

/**
 * The catalog's single-listing add flow: read the listing's columns,
 * verifying their types first when they are due, save the dataset, and
 * start its Parquet copy so the first build is under way before the dataset
 * is first opened. A listing picked in the catalog and a listing recommended
 * with it are added the same way.
 */
export function useAddCatalogListing(): CatalogListingAdder {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const { addingListingIds, waitingToAddListingId, insertTracked } =
    useInsertCatalogListing();
  const addCompanionAsync = useAddCatalogCompanion(insertTracked);

  const addListing = async (
    listing: DataCatalogListing.T,
  ): Promise<Dataset.T | undefined> => {
    const dataset = await insertTracked(listing);
    if (dataset === undefined) {
      return undefined;
    }
    const companions = await _readCompanionsToRecommend({
      catalogListingId: listing.id,
      workspaceId: workspace.id,
    });
    notifyDatasetAdded({
      title: t`Dataset added`,
      message: t`"${dataset.name}" is now in your workspace.`,
      recommendation:
        companions.length === 0
          ? undefined
          : {
              message: t`Recommended with it: ${_formatCompanionNames(companions)}`,
              action: t`Add them too`,
              onAddAll: () => {
                void _addCompanionsInTurn({
                  companions,
                  addCompanion: addCompanionAsync,
                });
              },
            },
    });
    return dataset;
  };

  return {
    addingListingIds,
    waitingToAddListingId,
    addListing,
    addCompanion: (companion) => {
      return addCompanionAsync(companion);
    },
  };
}
