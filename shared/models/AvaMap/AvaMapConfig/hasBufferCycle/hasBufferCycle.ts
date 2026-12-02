import { makeIdLookupMap } from "@avandar/utils";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer.ts";

function _hasCycleFrom(
  byId: ReadonlyMap<MapLayer.Id, MapLayer.T>,
  seen: ReadonlySet<MapLayer.Id>,
  currentId: MapLayer.Id | undefined,
): boolean {
  if (!currentId) {
    return false;
  }
  if (seen.has(currentId)) {
    return true;
  }
  const nextSeen = new Set(seen);
  nextSeen.add(currentId);
  const current = byId.get(currentId);
  const nextLayerId =
    current?.geoBinding?.type === "bufferOfLayer"
      ? current.geoBinding.layerId
      : undefined;
  return _hasCycleFrom(byId, nextSeen, nextLayerId);
}

/**
 * Returns whether following `bufferOfLayer` links from `startLayerId`
 * visits a layer twice.
 */
export function hasBufferCycle(
  layers: readonly MapLayer.T[],
  startLayerId: MapLayer.Id,
): boolean {
  return _hasCycleFrom(makeIdLookupMap(layers), new Set(), startLayerId);
}
