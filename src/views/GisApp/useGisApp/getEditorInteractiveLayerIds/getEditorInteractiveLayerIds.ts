import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { MapSpec } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/MapSpec.types";

/**
 * Gets the layer IDs the editor's canvas should hit-test.
 *
 * Adds each interactive layer's drawn lone-point paint, which the render list
 * leaves out when a layer is clustered only because of its size. For example,
 * an editor click handler needs it to open a point standing on its own.
 */
export function getEditorInteractiveLayerIds(
  options: Readonly<{
    layers: readonly MapLayer.T[];
    interactiveLayerIds: readonly string[];
    spec: MapSpec;
  }>,
): string[] {
  const renderedLayerIds = new Set(
    options.spec.layers.map((layer) => {
      return layer.id;
    }),
  );
  const interactiveLayerIds = new Set(options.interactiveLayerIds);
  const loneLayerIds = options.layers
    .filter((layer) => {
      return interactiveLayerIds.has(MapLayerIds.toLayerId(layer.id));
    })
    .map((layer) => {
      return MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id);
    })
    .filter((layerId) => {
      return renderedLayerIds.has(layerId);
    });

  return [...new Set([...options.interactiveLayerIds, ...loneLayerIds])];
}
