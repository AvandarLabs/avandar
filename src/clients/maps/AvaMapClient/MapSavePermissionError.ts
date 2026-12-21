import type { AvaMap } from "$/models/AvaMap/AvaMap";

/**
 * Indicates that a map save changed no row although the map's revision did
 * not move: the caller cannot update the map, or can no longer read it.
 */
export class MapSavePermissionError extends Error {
  /** Creates an error for a save the caller is not allowed to make. */
  constructor(mapId: AvaMap.Id) {
    super(`Map ${mapId} could not be updated by the current user.`);
    this.name = "MapSavePermissionError";
  }
}
