import { where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { uuid } from "$/lib/uuid";
import { DataCatalogRelationColumnClient } from "@/clients/data-catalog-listings/DataCatalogRelationColumnClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ColumnTypeVerifications } from "@/lib/openData/ColumnTypeVerifications";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { resolveOpenDataDatasetColumnInputs } from "@/views/DataManagerApp/DataImportView/DataCatalogView/buildOpenDataDatasetColumnInputs";
import { readCatalogColumnsForAdding } from "@/views/DataManagerApp/DataImportView/DataCatalogView/readCatalogColumnsForAdding/readCatalogColumnsForAdding";
import { useRequestCatalogParquetCopy } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useAddCatalogListing/useRequestCatalogParquetCopy";
import { CATALOG_LISTING_COMPANIONS_QUERY_KEY } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogListingCompanions/useCatalogListingCompanions";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { DataCatalogRelationColumn } from "$/models/data-catalog-listings/DataCatalogRelationColumn/DataCatalogRelationColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

type InsertCatalogListingResult = {
  addingListingIds: ReadonlySet<DataCatalogListing.Id>;
  waitingToAddListingId: DataCatalogListing.Id | undefined;
  insertTracked: (
    listing: DataCatalogListing.T,
  ) => Promise<Dataset.T | undefined>;
};

function useReadColumnsForAdding(): {
  waitingToAddListingId: DataCatalogListing.Id | undefined;
  readColumnsForAdding: (
    listing: DataCatalogListing.T,
  ) => Promise<readonly DataCatalogRelationColumn.T[] | undefined>;
} {
  const { t } = useLingui();
  const [waitingToAddListingId, setWaitingToAddListingId] = useState<
    DataCatalogListing.Id | undefined
  >();

  const readColumnsForAdding = async (
    listing: DataCatalogListing.T,
  ): Promise<readonly DataCatalogRelationColumn.T[] | undefined> => {
    setWaitingToAddListingId(listing.id);
    try {
      return await readCatalogColumnsForAdding({
        listing,
        coordinator: ColumnTypeVerifications,
        readColumns: (catalogListingId) => {
          return DataCatalogRelationColumnClient.getAll(
            where("catalog_listing_id", "eq", catalogListingId),
          );
        },
      });
    } catch (error) {
      Logger.warn("Could not verify a catalog listing's columns to add it", {
        catalogListingId: listing.id,
        error,
      });
      notifyError({
        title: t`Cannot add dataset yet`,
        message: t`We couldn't check this dataset's columns. Try adding it again.`,
      });
      return undefined;
    } finally {
      setWaitingToAddListingId(undefined);
    }
  };

  return { waitingToAddListingId, readColumnsForAdding };
}

function _buildInsertOpenDataPayload({
  listing,
  columns,
  workspaceId,
}: Readonly<{
  listing: DataCatalogListing.T;
  columns: NonNullable<ReturnType<typeof resolveOpenDataDatasetColumnInputs>>;
  workspaceId: Dataset.T["workspaceId"];
}>): Parameters<
  ReturnType<typeof DatasetClient.useInsertOpenDataDataset>[2]["mutateAsync"]
>[0] {
  return {
    catalogListingId: listing.id,
    columns,
    datasetDescription: listing.description ?? "",
    datasetId: uuid(),
    datasetName: listing.displayName,
    workspaceId,
  };
}

/**
 * The open-data insert mutation. The map reads workspace-wide column lists to
 * offer boundary datasets, so they are refreshed with the dataset list.
 */
function useInsertOpenDataMutation() {
  const [, , insertMutation] = DatasetClient.useInsertOpenDataDataset({
    queriesToInvalidate: [
      DatasetClient.QueryKeys.getAll(),
      DatasetColumnClient.QueryKeys.getAll(),
      CATALOG_LISTING_COMPANIONS_QUERY_KEY,
    ],
  });
  return insertMutation;
}

function useInsertCatalogDataset(
  readColumnsForAdding: (
    listing: DataCatalogListing.T,
  ) => Promise<readonly DataCatalogRelationColumn.T[] | undefined>,
): (listing: DataCatalogListing.T) => Promise<Dataset.T | undefined> {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const requestParquetCopy = useRequestCatalogParquetCopy();
  const insertMutation = useInsertOpenDataMutation();

  return async (
    listing: DataCatalogListing.T,
  ): Promise<Dataset.T | undefined> => {
    const columns = await readColumnsForAdding(listing);
    if (columns === undefined) {
      return undefined;
    }
    const columnInputs = resolveOpenDataDatasetColumnInputs({
      catalogColumns: [...columns],
      metadata: listing.metadata,
    });
    if (!columnInputs) {
      notifyError({
        title: t`Cannot add dataset`,
        message: t`This catalog listing has no column metadata. It cannot be imported yet.`,
      });
      return undefined;
    }
    const insertedDataset = insertMutation.mutateAsync(
      _buildInsertOpenDataPayload({
        listing,
        columns: columnInputs,
        workspaceId: workspace.id,
      }),
    );
    void requestParquetCopy(listing);
    return await insertedDataset.catch(() => {
      return undefined;
    });
  };
}

/** Tracks in-flight catalog inserts, reads columns, saves, starts copy. */
export function useInsertCatalogListing(): InsertCatalogListingResult {
  const [addingListingIds, setAddingListingIds] = useState<
    ReadonlySet<DataCatalogListing.Id>
  >(new Set());
  const { waitingToAddListingId, readColumnsForAdding } =
    useReadColumnsForAdding();
  const insertDataset = useInsertCatalogDataset(readColumnsForAdding);

  const insertTracked = async (
    listing: DataCatalogListing.T,
  ): Promise<Dataset.T | undefined> => {
    setAddingListingIds((ids) => {
      return new Set(ids).add(listing.id);
    });
    try {
      return await insertDataset(listing);
    } finally {
      setAddingListingIds((ids) => {
        const remainingIds = new Set(ids);
        remainingIds.delete(listing.id);
        return remainingIds;
      });
    }
  };

  return { addingListingIds, waitingToAddListingId, insertTracked };
}
