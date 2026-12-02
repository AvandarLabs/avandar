import { makeIdLookupMap } from "@avandar/utils";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer.ts";

/** Layers a layer reads from: its buffer source and its spatial filter. */
function _getDependencyIds(layer: MapLayer.T): MapLayer.Id[] {
  const bufferSourceIds =
    layer.geoBinding?.type === "bufferOfLayer"
      ? [layer.geoBinding.layerId]
      : [];
  const filterLayerIds = layer.spatialFilter
    ? [layer.spatialFilter.layerId]
    : [];
  return [...bufferSourceIds, ...filterLayerIds];
}

function _reachesLayerId(
  byId: ReadonlyMap<MapLayer.Id, MapLayer.T>,
  visitedIds: Set<MapLayer.Id>,
  targetLayerId: MapLayer.Id,
  candidateIds: readonly MapLayer.Id[],
): boolean {
  return candidateIds.some((currentId) => {
    if (currentId === targetLayerId) {
      return true;
    }
    const current = byId.get(currentId);
    if (!current || visitedIds.has(currentId)) {
      return false;
    }
    visitedIds.add(currentId);
    return _reachesLayerId(
      byId,
      visitedIds,
      targetLayerId,
      _getDependencyIds(current),
    );
  });
}

/**
 * Returns whether following buffer sources and spatial filters from
 * `startLayerId` leads back to it. Use it to refuse a spatial filter that
 * would make a layer depend on itself, for example sites filtered by their
 * own buffer. Missing layers end a path rather than count as a cycle.
 */
export function hasSpatialFilterCycle(
  layers: readonly MapLayer.T[],
  startLayerId: MapLayer.Id,
): boolean {
  const byId = makeIdLookupMap(layers);
  const startLayer = byId.get(startLayerId);
  const pendingIds = startLayer ? _getDependencyIds(startLayer) : [];
  return _reachesLayerId(
    byId,
    new Set<MapLayer.Id>(),
    startLayerId,
    pendingIds,
  );
}
