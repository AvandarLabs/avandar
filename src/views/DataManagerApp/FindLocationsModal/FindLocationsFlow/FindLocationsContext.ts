import { createContext, useContext } from "react";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  FindLocationsServices,
  LocationsRunOwner,
  OnLocationsRunStarted,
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

  /**
   * The session and access of the window, which its runs belong to. Undefined
   * for pages shown without a window.
   */
  runOwner?: LocationsRunOwner;
  services: FindLocationsServices;

  /** Every column of the dataset, for reading stored names. */
  columns: readonly DatasetColumn.T[];

  /** The columns a person can pick as address parts. */
  choices: readonly DatasetColumn.T[];

  /**
   * The saved address settings, or undefined when a read confirmed there
   * are none. Pages only mount once the settings have been read.
   */
  saved: SavedAddressSettings | undefined;

  /** Nothing may be agreed to unless this is "current". */
  setupStatus: FlowSetupStatus;

  /** Reads the columns and saved settings again after a failed read. */
  readSetupAgain: () => void;
  onRunStarted: OnLocationsRunStarted | undefined;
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
