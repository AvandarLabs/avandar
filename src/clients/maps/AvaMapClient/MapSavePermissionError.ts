import type { AvaMap } from "$/models/AvaMap/AvaMap";

/**
 * Signals that a map save matched no row while the map's revision stayed
 * unchanged, meaning the caller cannot update or read it. Catch it to report
 * an access failure and stop retrying, for example in a map editor.
 */
export class MapSavePermissionError extends Error {
  /** Creates an error for a save the caller is not allowed to make. */
  constructor(mapId: AvaMap.Id) {
    super(`Map ${mapId} could not be updated by the current user.`);
    this.name = "MapSavePermissionError";
  }
}
