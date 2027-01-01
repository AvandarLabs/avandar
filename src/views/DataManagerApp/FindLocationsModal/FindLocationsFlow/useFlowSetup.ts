import { useQuery } from "@avandar/query-hooks";
import { useState } from "react";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  FindLocationsServices,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FlowSetupStatus } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { UseQueryResult } from "@avandar/query-hooks";

/** The dataset's columns, and its address settings if any were saved. */
type KnownSetup = Readonly<{
  columns: readonly DatasetColumn.T[];
  saved: SavedAddressSettings | undefined;
}>;

/** What the flow starts from, and how reading it went. */
export type FlowSetup = Readonly<{
  /** The last read setup, or undefined while nothing was read yet. */
  known: KnownSetup | undefined;
  status: FlowSetupStatus;
  readAgain: () => void;
}>;

/**
 * What a query read since the flow opened, and no cached answer before. A
 * failed read also counts as fetched, and keeps the older answer.
 */
function _getDataReadHere<Data>(
  result: UseQueryResult<Data>,
): Data | undefined {
  return result.isFetchedAfterMount && !result.isError
    ? result.data
    : undefined;
}

/** Whether a query stopped without an answer, such as while offline. */
function _hasStoppedWithoutAnswer(result: UseQueryResult<unknown>): boolean {
  return (
    result.fetchStatus !== "fetching" &&
    (result.isError || (result.isPaused && result.data === undefined))
  );
}

function _getStatus(
  options: Readonly<{
    latest: KnownSetup | undefined;
    results: ReadonlyArray<UseQueryResult<unknown>>;
  }>,
): FlowSetupStatus {
  if (options.results.some(_hasStoppedWithoutAnswer)) {
    return "failed";
  }
  return options.latest === undefined ? "reading" : "current";
}

/**
 * The latest setup if it is known, and otherwise the last one that was.
 * Saved settings are withheld while they are read again, and the pages must
 * outlive that: one of them may hold an agreement that is being saved.
 */
function useLastKnownSetup(
  latest: Readonly<{
    columns: KnownSetup["columns"] | undefined;
    settingsRead: Pick<KnownSetup, "saved"> | undefined;
  }>,
): KnownSetup | undefined {
  const [known, setKnown] = useState<KnownSetup | undefined>(undefined);
  // New settings can end an agreement, so they never wait for columns that
  // could not be read. New columns do wait for the settings, which tell the
  // filled location columns apart from the address ones.
  const { columns = known?.columns, settingsRead } = latest;
  if (
    columns === undefined ||
    settingsRead === undefined ||
    (columns === known?.columns && settingsRead.saved === known.saved)
  ) {
    return known;
  }
  const { saved } = settingsRead;
  setKnown({ columns, saved });
  return { columns, saved };
}

/**
 * Reads what the Find locations pages start from, for `FindLocationsFlow`.
 * Both reads happen again when the flow opens, and whenever saving settings
 * or finishing a run refreshes the dataset, so new location columns drop out
 * of the column choices.
 */
export function useFlowSetup(
  options: Readonly<{
    datasetId: Dataset.Id;
    services: FindLocationsServices;
  }>,
): FlowSetup {
  const { datasetId, services } = options;
  const [, , columnsResult] = useQuery({
    // `refreshLocatedDataset` finds a dataset's column reads by this start of
    // the key. The rest keeps the read, which ends with the window, apart
    // from the ones other views share.
    queryKey: [
      ...DatasetColumnClient.QueryKeys.getAll(),
      { datasetId, view: "findLocations" },
    ],
    queryFn: () => {
      return services.getDatasetColumns({ datasetId });
    },
    refetchOnMount: "always",
  });
  const [, , savedResult] = useQuery({
    ...services.getSavedSettingsQuery(datasetId),
    refetchOnMount: "always",
  });
  const columns = _getDataReadHere(columnsResult);
  const saved = _getDataReadHere(savedResult);
  const settingsRead =
    saved === undefined ? undefined : { saved: saved ?? undefined };
  const latest =
    columns === undefined || settingsRead === undefined
      ? undefined
      : { columns, saved: settingsRead.saved };
  return {
    known: useLastKnownSetup({ columns, settingsRead }),
    status: _getStatus({ latest, results: [columnsResult, savedResult] }),
    readAgain: () => {
      void columnsResult.refetch();
      void savedResult.refetch();
    },
  };
}
