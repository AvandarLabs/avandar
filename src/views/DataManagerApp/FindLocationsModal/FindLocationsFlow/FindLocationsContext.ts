import { createContext, useContext } from "react";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  FindLocationsServices,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/**
 * Whether the columns and saved settings the pages show are what the last
 * read returned. While they are being read again, or could not be, the pages
 * keep what they had.
 */
export type FlowSetupStatus = "current" | "reading" | "failed";

/**
 * What every page of Find locations reads. It exists only once the dataset's
 * columns and saved settings are known.
 */
export type FindLocationsContextValue = {
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;

  /** The person who agrees and starts the run. */
  userId: string;
  services: FindLocationsServices;

  /** Every column of the dataset, for reading stored names. */
  columns: readonly DatasetColumn.T[];

  /** The columns a person can pick as address parts. */
  choices: readonly DatasetColumn.T[];

  /**
   * The saved address settings, or `null` when the dataset is known to have
   * none. Never pass `null` for settings that are still loading or can no
   * longer be read: show the pages only once this is known.
   */
  saved: SavedAddressSettings | null;

  /** Nothing may be agreed to unless this is "current". */
  setupStatus: FlowSetupStatus;

  /** Reads the columns and saved settings again after a failed read. */
  readSetupAgain: () => void;
  onRunStarted: ((jobId: BackgroundJob.Id) => void) | undefined;
  onClose: () => void;
};

/**
 * Shares one window's dataset, services, and callbacks with its pages.
 * `FindLocationsFlow` provides it, and the pages read it through
 * `useFindLocationsContext`.
 */
export const FindLocationsContext = createContext<
  FindLocationsContextValue | undefined
>(undefined);

/**
 * Gets what a page of Find locations needs: the dataset, its columns and
 * saved settings, and the calls it can make. Throws outside
 * `FindLocationsFlow`.
 */
export function useFindLocationsContext(): FindLocationsContextValue {
  const contextValue = useContext(FindLocationsContext);
  if (contextValue === undefined) {
    throw new Error(
      "useFindLocationsContext must be used inside FindLocationsFlow",
    );
  }
  return contextValue;
}
