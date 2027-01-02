import { where } from "@avandar/utils";
import { notifyManager, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { getDatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { DatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import type { QueryKey } from "@tanstack/react-query";

/** A dataset's columns, as far as they are known to be current. */
export type CurrentLocationColumns = {
  /**
   * Every column of the dataset. Undefined until a list that can be trusted
   * was read, so a column the settings name but this list lacks is gone.
   */
  columns: DatasetColumn.T[] | undefined;
  /**
   * The ones the location settings name. Undefined unless the dataset's
   * current columns include all of them.
   */
  locationColumns: DatasetLocationColumns | undefined;
  /**
   * Whether `columns` waits for a read that is under way, paused or about to
   * start. False while a list that can be trusted is only read again.
   */
  isLoading: boolean;
  /** Whether a read waits for a connection, so it may not answer for long. */
  isPaused: boolean;
};

/** Whether a cached answer was marked outdated and not read again since. */
function useIsQueryOutdated(queryKey: QueryKey): boolean {
  const queryClient = useQueryClient();
  const queryCache = queryClient.getQueryCache();
  // The cache also reports queries that other components start as they render,
  // when nothing may update. Batching passes each report on afterwards.
  const subscribe = useCallback(
    (onChange: () => void) => {
      return queryCache.subscribe(notifyManager.batchCalls(onChange));
    },
    [queryCache],
  );
  const getIsOutdated = () => {
    return queryClient.getQueryState(queryKey)?.isInvalidated ?? false;
  };
  return useSyncExternalStore(subscribe, getIsOutdated, getIsOutdated);
}

/**
 * Finds the address and output columns of a dataset's location settings among
 * its current columns, in the same cached list the query engine counts with.
 * The engine calls every address missing when that list lacks any of them.
 *
 * A reconnect or a new session only marks the list outdated, and a list cached
 * before the locations were set up lacks the output columns. This reads such a
 * list again, but not before the settings are verified, since that shows the
 * person can still read the dataset. A failed read, or a list that still lacks
 * a column, is read once more each time the settings are verified again.
 */
export function useCurrentLocationColumns(
  options: Readonly<{
    binding: DatasetGeocodingBinding.T | undefined;
    datasetId: Dataset.Id;
    /** Which verification of the settings this is, once they are verified. */
    settingsEpoch: number | undefined;
  }>,
): CurrentLocationColumns {
  const { binding, datasetId, settingsEpoch } = options;
  const columnsOfDataset = where("dataset_id", "in", [datasetId]);
  const [columns, , { fetchStatus, isError, refetch }] =
    DatasetColumnClient.useGetAll(columnsOfDataset);
  const isOutdated = useIsQueryOutdated(
    DatasetColumnClient.QueryKeys.getAll(columnsOfDataset),
  );
  // Every dataset counts its own epochs, so another one can have the same.
  const settingsVersion =
    settingsEpoch === undefined ? undefined : `${datasetId}:${settingsEpoch}`;
  const [checkedVersion, setCheckedVersion] = useState<string>();
  const locationColumns = getDatasetLocationColumns({
    binding,
    columns: columns ?? [],
  });
  const isIncomplete = columns !== undefined && locationColumns === undefined;
  const isNewlyVerified =
    settingsVersion !== undefined && settingsVersion !== checkedVersion;
  const isReadDue =
    (isOutdated && !isError) || (isNewlyVerified && (isError || isIncomplete));
  useEffect(() => {
    if (settingsVersion === undefined) {
      return;
    }
    setCheckedVersion(settingsVersion);
    if (isReadDue) {
      void refetch({ cancelRefetch: false });
    }
  }, [isReadDue, refetch, settingsVersion]);
  // A routine read of a list that can be trusted, such as one that only
  // expired, leaves it in use. Its answer replaces the list if it differs.
  // An outdated list is not trusted either, and makes a read due above.
  const isAnswerNeeded = columns === undefined || isError || isIncomplete;
  const isLoading = isReadDue || (fetchStatus !== "idle" && isAnswerNeeded);
  const areColumnsCurrent = !isLoading && !isError;
  return {
    columns: areColumnsCurrent ? columns : undefined,
    locationColumns: areColumnsCurrent ? locationColumns : undefined,
    isLoading,
    isPaused: fetchStatus === "paused",
  };
}
