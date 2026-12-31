import type { AvaMap } from "$/models/AvaMap/AvaMap";

/** Identifies a map whose publication inputs could not be read. */
export class MapPublishInputError extends Error {
  readonly mapId: AvaMap.Id;
  readonly mapName: string | undefined;

  /** Names the map only when its readable workspace record is available. */
  constructor({
    mapId,
    mapName,
    cause,
  }: Readonly<{
    mapId: AvaMap.Id;
    mapName?: string;
    cause?: unknown;
  }>) {
    super(
      `Cannot publish: map ${mapId} is unavailable or outside this workspace, or its inputs could not be read.`,
      { cause },
    );
    this.name = "MapPublishInputError";
    this.mapId = mapId;
    this.mapName = mapName;
  }
}
