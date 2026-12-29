import { makeIdLookupMap } from "@avandar/utils";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer.ts";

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
  const seen = new Set<MapLayer.Id>();
  let currentLayer = byId.get(layerId);
  if (currentLayer?.geoBinding?.type !== "bufferOfLayer") {
    return false;
  }
  while (currentLayer?.geoBinding?.type === "bufferOfLayer") {
    if (seen.has(currentLayer.id)) {
      return false;
    }
    seen.add(currentLayer.id);
    currentLayer = byId.get(currentLayer.geoBinding.layerId);
  }
  const bindingType = currentLayer?.geoBinding?.type;
  return (
    currentLayer?.sensitivity.mode === "jitter" &&
    (bindingType === "geometryColumn" || bindingType === "latLngColumns")
  );
}
