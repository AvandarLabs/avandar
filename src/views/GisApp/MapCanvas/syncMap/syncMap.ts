import {
  makeSet,
  objectEntries,
  objectKeys,
  prop,
  propEq,
  propPasses,
} from "@avandar/utils";
import { MapChromeOverlayIds } from "@/views/GisApp/MapCanvas/useMapChromeOverlays";
import type {
  MapLayerSpec,
  MapSourceSpec,
  MapSpec,
} from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/MapSpec.types";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";

function _isChromeOverlayId(id: string): boolean {
  return (
    id === MapChromeOverlayIds.aoiSource ||
    id === MapChromeOverlayIds.aoiLineLayer ||
    id === MapChromeOverlayIds.measureSource ||
    id === MapChromeOverlayIds.measureLineLayer ||
    id === MapChromeOverlayIds.measureFillLayer ||
    id === MapChromeOverlayIds.annotationPreviewSource ||
    id === MapChromeOverlayIds.annotationPreviewLineLayer
  );
}

function _raiseChromeOverlayLayers(map: MapLibreMap): void {
  [
    MapChromeOverlayIds.aoiLineLayer,
    MapChromeOverlayIds.measureFillLayer,
    MapChromeOverlayIds.measureLineLayer,
    MapChromeOverlayIds.annotationPreviewLineLayer,
  ].forEach((layerId) => {
    if (map.getLayer(layerId)) {
      map.moveLayer(layerId);
    }
  });
}

/** Finds the spec for a layer id within a `MapSpec`, if it is present. */
function _findLayerSpec({
  spec,
  layerId,
}: {
  spec: MapSpec;
  layerId: string;
}): MapLayerSpec | undefined {
  return spec.layers.find(propEq("id", layerId));
}

/** Applies only the paint properties whose values differ. */
function _syncPaint({
  map,
  layerSpec,
  previousLayerSpec,
}: {
  map: MapLibreMap;
  layerSpec: MapLayerSpec;
  previousLayerSpec: MapLayerSpec | undefined;
}): void {
  objectEntries(layerSpec.paint).forEach((paintEntry) => {
    if (!paintEntry) {
      return;
    }
    const [property, value] = paintEntry;
    const previousValue =
      previousLayerSpec?.paint[property as keyof MapLayerSpec["paint"]];
    if (JSON.stringify(previousValue) === JSON.stringify(value)) {
      return;
    }
    map.setPaintProperty(layerSpec.id, property, value);
  });
}

/** Applies only the layout properties whose values differ. */
function _syncLayout({
  map,
  layerSpec,
  previousLayerSpec,
}: {
  map: MapLibreMap;
  layerSpec: MapLayerSpec;
  previousLayerSpec: MapLayerSpec | undefined;
}): void {
  const nextLayout = layerSpec.layout ?? { visibility: "visible" };
  const previousLayout = previousLayerSpec?.layout ?? {
    visibility: "visible",
  };
  objectEntries(nextLayout).forEach((layoutEntry) => {
    if (!layoutEntry) {
      return;
    }
    const [property, value] = layoutEntry;
    const previousValue =
      previousLayout[property as keyof typeof previousLayout];
    if (JSON.stringify(previousValue) === JSON.stringify(value)) {
      return;
    }
    map.setLayoutProperty(layerSpec.id, property, value);
  });
}

/** MapLibre's lowest zoom bound for a layer that sets none. */
const DEFAULT_MIN_ZOOM = 0;

/** MapLibre's highest zoom bound for a layer that sets none. */
const DEFAULT_MAX_ZOOM = 24;

/**
 * Applies a kept layer's zoom range when it differs from the last one
 * applied. `addLayer` reads the range from the spec, but an existing layer
 * only changes range through `setLayerZoomRange`.
 */
function _syncZoomRange({
  map,
  layerSpec,
  previousLayerSpec,
}: {
  map: MapLibreMap;
  layerSpec: MapLayerSpec;
  previousLayerSpec: MapLayerSpec | undefined;
}): void {
  const minzoom = layerSpec.minzoom ?? DEFAULT_MIN_ZOOM;
  const maxzoom = layerSpec.maxzoom ?? DEFAULT_MAX_ZOOM;
  const previousMinzoom = previousLayerSpec?.minzoom ?? DEFAULT_MIN_ZOOM;
  const previousMaxzoom = previousLayerSpec?.maxzoom ?? DEFAULT_MAX_ZOOM;
  if (minzoom === previousMinzoom && maxzoom === previousMaxzoom) {
    return;
  }
  map.setLayerZoomRange(layerSpec.id, minzoom, maxzoom);
}

/**
 * Removes layers and sources that `nextSpec` no longer references.
 *
 * Layers are removed before their sources, because MapLibre refuses to
 * remove a source that a layer still references.
 */
function _removeStaleLayersAndSources({
  map,
  previousSpec,
  nextSpec,
  nextLayerIds,
}: {
  map: MapLibreMap;
  previousSpec: MapSpec;
  nextSpec: MapSpec;
  nextLayerIds: ReadonlySet<string>;
}): void {
  previousSpec.layers.forEach((layerSpec) => {
    if (
      !_isChromeOverlayId(layerSpec.id) &&
      !nextLayerIds.has(layerSpec.id) &&
      map.getLayer(layerSpec.id)
    ) {
      map.removeLayer(layerSpec.id);
    }
  });
  objectKeys(previousSpec.sources).forEach((sourceId) => {
    if (
      !_isChromeOverlayId(sourceId) &&
      !(sourceId in nextSpec.sources) &&
      map.getSource(sourceId)
    ) {
      map.removeSource(sourceId);
    }
  });
}

function _hasClusterOptionsChanged({
  previousSourceSpec,
  nextSourceSpec,
}: {
  previousSourceSpec: MapSourceSpec;
  nextSourceSpec: MapSourceSpec;
}): boolean {
  return (
    previousSourceSpec.cluster !== nextSourceSpec.cluster ||
    previousSourceSpec.clusterRadius !== nextSourceSpec.clusterRadius ||
    previousSourceSpec.clusterMaxZoom !== nextSourceSpec.clusterMaxZoom
  );
}

/**
 * Removes sources whose worker-time clustering options changed, along with
 * the layers that prevent MapLibre from removing those sources.
 */
function _removeSourcesWithChangedClusterOptions({
  map,
  previousSpec,
  nextSpec,
}: {
  map: MapLibreMap;
  previousSpec: MapSpec;
  nextSpec: MapSpec;
}): void {
  objectEntries(nextSpec.sources).forEach(([sourceId, nextSourceSpec]) => {
    const previousSourceSpec = previousSpec.sources[sourceId];
    if (
      !previousSourceSpec ||
      !_hasClusterOptionsChanged({ previousSourceSpec, nextSourceSpec }) ||
      !map.getSource(sourceId)
    ) {
      return;
    }
    previousSpec.layers.forEach((layerSpec) => {
      if (layerSpec.source === sourceId && map.getLayer(layerSpec.id)) {
        map.removeLayer(layerSpec.id);
      }
    });
    map.removeSource(sourceId);
  });
}

/**
 * Adds sources `nextSpec` introduces and refreshes the data of ones that
 * already exist.
 *
 * A source's `data` is only pushed to the map with `setData` when it is a
 * different object than what was last applied. This is sound because every
 * function upstream of `syncMap` is pure and produces a fresh
 * `FeatureCollection` on every call, so a changed reference always means
 * changed data. Mutating a `FeatureCollection` in place instead of replacing
 * it would defeat this check and leave the map showing stale data.
 */
function _syncSources({
  map,
  previousSpec,
  nextSpec,
}: {
  map: MapLibreMap;
  previousSpec: MapSpec;
  nextSpec: MapSpec;
}): void {
  objectEntries(nextSpec.sources).forEach(([sourceId, sourceSpec]) => {
    const existingSource = map.getSource(sourceId) as GeoJSONSource | undefined;
    if (existingSource) {
      if (previousSpec.sources[sourceId]?.data !== sourceSpec.data) {
        existingSource.setData(sourceSpec.data);
      }
      return;
    }
    map.addSource(sourceId, sourceSpec);
  });
}

/**
 * Determines whether an explicit `moveLayer` pass is required to reach
 * `nextSpec`'s draw order.
 *
 * MapLibre's `addLayer` always appends to the top, so the order the map ends
 * up in after adding every new layer is the surviving layers from
 * `previousSpec` (filtered to ids `nextSpec` keeps, in their previous order)
 * followed by the newly introduced ids, in the order they appear in
 * `nextSpec.layers`. A `moveLayer` pass is only needed when that effective
 * order does not already match the requested order.
 */
function _needsReorder({
  map,
  previousSpec,
  nextSpec,
  nextLayerIds,
}: {
  map: MapLibreMap;
  previousSpec: MapSpec;
  nextSpec: MapSpec;
  nextLayerIds: ReadonlySet<string>;
}): boolean {
  const survivingIds = previousSpec.layers
    .filter(
      propPasses<MapLayerSpec, "id", string>(
        "id",
        (layerId): layerId is string => {
          return nextLayerIds.has(layerId) && Boolean(map.getLayer(layerId));
        },
      ),
    )
    .map(prop("id"));
  const newIds = nextSpec.layers.map(prop("id")).filter((layerId) => {
    return !map.getLayer(layerId);
  });
  const effectiveOrder = [...survivingIds, ...newIds];
  const targetOrder = nextSpec.layers.map(prop("id"));
  return effectiveOrder.some((layerId, layerIndex) => {
    return layerId !== targetOrder[layerIndex];
  });
}

/**
 * Adds layers `nextSpec` introduces, repaints ones that already exist, and
 * restores the requested draw order when it would not otherwise fall out of
 * the add pass.
 */
function _applyLayers({
  map,
  previousSpec,
  nextSpec,
  nextLayerIds,
}: {
  map: MapLibreMap;
  previousSpec: MapSpec;
  nextSpec: MapSpec;
  nextLayerIds: ReadonlySet<string>;
}): void {
  const needsReorder = _needsReorder({
    map,
    previousSpec,
    nextSpec,
    nextLayerIds,
  });

  nextSpec.layers.forEach((layerSpec) => {
    const previousLayerSpec = _findLayerSpec({
      spec: previousSpec,
      layerId: layerSpec.id,
    });
    const existingLayer = map.getLayer(layerSpec.id);
    if (existingLayer && existingLayer.type !== layerSpec.type) {
      map.removeLayer(layerSpec.id);
    }
    if (!map.getLayer(layerSpec.id)) {
      map.addLayer(layerSpec);
    } else {
      _syncPaint({ map, layerSpec, previousLayerSpec });
      _syncLayout({ map, layerSpec, previousLayerSpec });
      _syncZoomRange({ map, layerSpec, previousLayerSpec });
    }
    if (needsReorder) {
      // Moving each layer to the top in requested order leaves them in the
      // correct bottom-to-top stack, whether it was just added or already
      // existed.
      map.moveLayer(layerSpec.id);
    }
  });
}

/**
 * Brings a MapLibre map in line with `nextSpec`, doing the minimum work.
 *
 * This is the only function in the GIS app that calls MapLibre imperatively.
 * It deliberately registers no event listeners: interaction handlers are
 * attached once by the canvas, so repeated syncs cannot accumulate them.
 *
 * @param params The map to update and the specs to diff.
 * @param params.map The live MapLibre map to mutate.
 * @param params.previousSpec What was last applied, used to diff. Pass an
 * empty spec after a style reload, when the map has dropped everything.
 * @param params.nextSpec The desired state: sources and layers, ordered
 * bottom to top.
 * @returns void
 */
export function syncMap({
  map,
  previousSpec,
  nextSpec,
}: {
  map: MapLibreMap;
  previousSpec: MapSpec;
  nextSpec: MapSpec;
}): void {
  const nextLayerIds = makeSet(nextSpec.layers, { key: "id" });

  _removeStaleLayersAndSources({
    map,
    previousSpec,
    nextSpec,
    nextLayerIds,
  });
  _removeSourcesWithChangedClusterOptions({ map, previousSpec, nextSpec });
  _syncSources({ map, previousSpec, nextSpec });
  _applyLayers({ map, previousSpec, nextSpec, nextLayerIds });
  _raiseChromeOverlayLayers(map);
}
