import { makeIdLookupMap } from "@avandar/utils";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer.ts";

function _findBufferChainEnd(
  byId: ReadonlyMap<MapLayer.Id, MapLayer.T>,
  seen: ReadonlySet<MapLayer.Id>,
  current: MapLayer.T | undefined,
): MapLayer.T | undefined {
  if (current?.geoBinding?.type !== "bufferOfLayer") {
    return current;
  }
  if (seen.has(current.id)) {
    return undefined;
  }
  const nextSeen = new Set(seen);
  nextSeen.add(current.id);
  return _findBufferChainEnd(
    byId,
    nextSeen,
    byId.get(current.geoBinding.layerId),
  );
}

/**
 * Returns whether `layerId` is a buffer whose chain of `bufferOfLayer` links
 * ends at a `jitter` layer drawn from exact point positions (a geometry
 * column or latitude and longitude columns).
 *
 * Rings centered on those exact points would reveal the locations jitter
 * hides, to a viewer or to any probe layer filtered by them. A cyclic or
 * broken chain returns false: other checks reject those.
 */
export function isBufferOfDisplacedPoints(
  layers: readonly MapLayer.T[],
  layerId: MapLayer.Id,
): boolean {
  const byId = makeIdLookupMap(layers);
  const startLayer = byId.get(layerId);
  if (startLayer?.geoBinding?.type !== "bufferOfLayer") {
    return false;
  }
  const chainEnd = _findBufferChainEnd(byId, new Set(), startLayer);
  const bindingType = chainEnd?.geoBinding?.type;
  return (
    chainEnd?.sensitivity.mode === "jitter" &&
    (bindingType === "geometryColumn" || bindingType === "latLngColumns")
  );
}
