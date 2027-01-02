import type { AvaMap } from "$/models/AvaMap/AvaMap";

/**
 * Thrown while a publish is prepared when the datasets that a map reads cannot
 * be worked out, so neither its limits nor its access can be checked. The
 * publish UI names the map and the layers to fix. The message is for logs
 * only.
 */
export class MapPublishDependenciesError extends Error {
  readonly mapId: AvaMap.Id;
  readonly mapName: string;
  /** The layers at fault, hidden ones too, in layer order. */
  readonly layerNames: readonly string[];

  constructor({
    mapId,
    mapName,
    layerNames,
    cause,
  }: Readonly<{
    mapId: AvaMap.Id;
    mapName: string;
    layerNames: readonly string[];
    cause?: unknown;
  }>) {
    super(
      `Cannot publish map ${mapId}: the datasets its layers read could not be determined.`,
      { cause },
    );
    this.name = "MapPublishDependenciesError";
    this.mapId = mapId;
    this.mapName = mapName;
    this.layerNames = layerNames;
  }
}
