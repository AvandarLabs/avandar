import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

/** A point on the map, in WGS 84 degrees. */
export type PlaceCoordinate = { latitude: number; longitude: number };

/**
 * One place as the place form produces it, before it has an identity. Text
 * fields left empty are `undefined`, which is stored as SQL `NULL`.
 */
export type PlaceInput = {
  name: string;
  address: string | undefined;
  latitude: number;
  longitude: number;

  /** Local wall-clock time, `YYYY-MM-DDTHH:mm` (a `datetime-local` value). */
  startsAt: string | undefined;

  /** Local wall-clock time, `YYYY-MM-DDTHH:mm`. */
  endsAt: string | undefined;
  notes: string | undefined;
};

/** One stored place: its input plus the id that Edit, Move, and Delete use. */
export type PlaceRow = PlaceInput & { placeId: string };

/**
 * A places dataset's rows together with the stored record they were read from.
 * `PlacesStore.readPlaces` returns it. Whoever edits the rows passes the record
 * on to `PlacesStore.writePlaces`, so that the save is compared with what the
 * edit was based on.
 */
export type StoredPlaces = {
  rows: PlaceRow[];
  virtualDataset: VirtualDataset.T;
};

/** A workspace's places datasets, and whether that list is final. */
export type PlacesDatasetLookup = Readonly<{
  datasetIds: ReadonlySet<Dataset.Id>;

  /**
   * False while the list loads or reloads, and after it fails to load. A
   * dataset missing from `datasetIds` may then still be a places dataset.
   */
  isResolved: boolean;
}>;

/**
 * Where a places dataset's rows live. The GIS app's place tool reads and
 * rewrites rows only through this, so the storage behind it (a virtual
 * dataset, or a rewritten CSV dataset) can change without touching the UI.
 */
export type PlacesStore = {
  createPlacesDataset: (
    options: Readonly<{
      workspaceId: Workspace.Id;
      userId: User.Id;
      datasetName: string;
    }>,
  ) => Promise<Dataset.T>;
  readPlaces: (
    options: Readonly<{
      workspaceId: Workspace.Id;
      userId: User.Id;
      datasetId: Dataset.Id;
    }>,
  ) => Promise<StoredPlaces>;

  /**
   * Replaces all rows of a places dataset. `from` is the record that
   * `readPlaces` returned with the rows that were edited. Do not read it again
   * before the write: a place that somebody saved in between is missing from
   * `rows`, and a newer record would hide that it gets overwritten.
   */
  writePlaces: (
    options: Readonly<{ from: VirtualDataset.T; rows: readonly PlaceRow[] }>,
  ) => Promise<void>;

  /**
   * The workspace's places datasets, with whether the list is final. Use it
   * where treating a places dataset as an ordinary one would expose its
   * `place_id`. A React hook.
   */
  usePlacesDatasetLookup: (
    workspaceId: Workspace.Id | undefined,
  ) => PlacesDatasetLookup;

  /** Ids of the workspace's places datasets. A React hook. */
  usePlacesDatasetIds: (
    workspaceId: Workspace.Id | undefined,
  ) => ReadonlySet<Dataset.Id>;
};
