import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { ZodError } from "zod";

/**
 * Signals that a map config failed its persisted schema before any save
 * request was sent, with the schema's `ZodError` as `cause`. Catch it to
 * report invalid map settings without retrying, for example in a map editor.
 */
export class MapSaveValidationError extends Error {
  /** Creates an error for a config the persisted schema rejected. */
  constructor(mapId: AvaMap.Id, cause: ZodError) {
    super(`Map ${mapId} config failed validation before saving.`, { cause });
    this.name = "MapSaveValidationError";
  }
}
