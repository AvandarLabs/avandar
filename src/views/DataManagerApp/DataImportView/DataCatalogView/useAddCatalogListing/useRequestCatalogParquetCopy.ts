import { useLingui } from "@lingui/react/macro";
import { readRememberedCompleteSample } from "@/lib/openData/fetchOpenDataColumnTypeSample/fetchOpenDataColumnTypeSample";
import { requestOpenDataParquetCopy } from "@/lib/openData/requestOpenDataParquetCopy/requestOpenDataParquetCopy";
import { Logger } from "@/utils/Logger";
import { notifySuccess, notifyWarning } from "@/utils/notifications/notify";
import { requestParquetCopyForAdding } from "@/views/DataManagerApp/DataImportView/DataCatalogView/requestParquetCopyForAdding/requestParquetCopyForAdding";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";

/**
 * Starts a listing's Parquet copy as it is added, so the first build is under
 * way before the dataset is first opened. A complete sample the preview
 * already read becomes the copy, rather than reading the source again.
 */
export function useRequestCatalogParquetCopy(): (
  listing: DataCatalogListing.T,
) => Promise<void> {
  const { t } = useLingui();

  return async (listing: DataCatalogListing.T): Promise<void> => {
    try {
      const copyStatus = await requestParquetCopyForAdding({
        listing,
        requestCopy: requestOpenDataParquetCopy,
        readCompleteSample: readRememberedCompleteSample,
      });
      if (copyStatus === "preparing") {
        notifySuccess({
          title: t`Preparing your data`,
          message: t`"${listing.displayName}" is being prepared. Large datasets can take a few minutes to open the first time.`,
        });
      } else if (copyStatus === "failed") {
        notifyWarning({
          title: t`Data not ready`,
          message: t`We couldn't prepare the data for "${listing.displayName}", so it may not open.`,
        });
      }
    } catch (error) {
      Logger.warn("Could not request a catalog listing's Parquet copy", {
        catalogListingId: listing.id,
        error,
      });
    }
  };
}
