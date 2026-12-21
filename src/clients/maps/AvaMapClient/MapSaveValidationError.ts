import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { ZodError } from "zod";

/**
 * Indicates that a map config failed its persisted schema before the save
 * sent a request. The schema's `ZodError` is the cause.
 */
export class MapSaveValidationError extends Error {
  /** Creates an error for a config the persisted schema rejected. */
  constructor(mapId: AvaMap.Id, cause: ZodError) {
    super(`Map ${mapId} config failed validation before saving.`, { cause });
    this.name = "MapSaveValidationError";
  }
}
