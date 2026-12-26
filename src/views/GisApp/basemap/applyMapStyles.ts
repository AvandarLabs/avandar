import { mapSemanticColors } from "@/views/GisApp/basemap/mapColors";
import type { LayerSpecification, Map as MapLibreMap } from "maplibre-gl";

type PaintPropertyName = Parameters<MapLibreMap["setPaintProperty"]>[1];
type PaintPropertyEntry = readonly [
  layerId: string,
  property: PaintPropertyName,
  color: string,
];

const WATER_LAYER_PAINT_PROPERTIES: readonly PaintPropertyEntry[] = [
  ["water", "fill-color", mapSemanticColors.water],
  ["waterway", "line-color", mapSemanticColors.waterway],
  ["ocean", "fill-color", mapSemanticColors.ocean],
];

const LAND_AND_ROAD_PAINT_PROPERTIES: readonly PaintPropertyEntry[] = [
  ["landcover", "fill-color", mapSemanticColors.landcover],
  ["road-motorway", "line-color", mapSemanticColors.roadMotorway],
  ["road-trunk", "line-color", mapSemanticColors.roadTrunk],
  ["road-primary", "line-color", mapSemanticColors.roadPrimary],
  ["road-secondary", "line-color", mapSemanticColors.roadSecondary],
  ["road-tertiary", "line-color", mapSemanticColors.roadTertiary],
  ["road-residential", "line-color", mapSemanticColors.roadResidential],
  ["road-service", "line-color", mapSemanticColors.roadService],
  ["road-path", "line-color", mapSemanticColors.roadPath],
  ["landuse-park", "fill-color", mapSemanticColors.park],
  ["park", "fill-color", mapSemanticColors.park],
  ["grass", "fill-color", mapSemanticColors.grass],
  ["forest", "fill-color", mapSemanticColors.forest],
  ["wood", "fill-color", mapSemanticColors.wood],
  ["vegetation", "fill-color", mapSemanticColors.landuse],
];

const EXTRUSION_AND_ADMIN_PAINT_PROPERTIES: readonly PaintPropertyEntry[] = [
  ["building-extrusion", "fill-color", mapSemanticColors.buildingExtrusion],
  ["admin-boundary", "line-color", mapSemanticColors.adminBoundary],
  ["admin-fill", "fill-color", mapSemanticColors.adminFill],
];

function _applyPaintEntries({
  map,
  entries,
}: {
  map: MapLibreMap;
  entries: readonly PaintPropertyEntry[];
}): void {
  entries.forEach(([layerId, property, color]) => {
    if (map.getLayer(layerId)) {
      map.setPaintProperty(layerId, property, color);
    }
  });
}

function _applyExactLayerStyles(map: MapLibreMap): void {
  _applyPaintEntries({ map, entries: WATER_LAYER_PAINT_PROPERTIES });
  const backgroundLayer = map.getLayer("background");
  if (backgroundLayer && backgroundLayer.type === "background") {
    map.setPaintProperty(
      "background",
      "background-color",
      mapSemanticColors.background,
    );
  }
  _applyPaintEntries({ map, entries: LAND_AND_ROAD_PAINT_PROPERTIES });
  if (map.getLayer("building")) {
    map.setPaintProperty("building", "fill-color", mapSemanticColors.building);
    map.setPaintProperty(
      "building",
      "fill-outline-color",
      mapSemanticColors.buildingOutline,
    );
  }
  _applyPaintEntries({ map, entries: EXTRUSION_AND_ADMIN_PAINT_PROPERTIES });
}

function _getFallbackRoadColor(layerId: string): string | undefined {
  if (layerId.includes("motorway") || layerId.includes("trunk")) {
    return mapSemanticColors.roadMotorway;
  }
  if (layerId.includes("primary")) {
    return mapSemanticColors.roadPrimary;
  }
  if (layerId.includes("secondary")) {
    return mapSemanticColors.roadSecondary;
  }
  if (layerId.includes("tertiary")) {
    return mapSemanticColors.roadTertiary;
  }
  if (layerId.includes("residential")) {
    return mapSemanticColors.roadResidential;
  }
  return undefined;
}

function _isFallbackLanduseFill(layerId: string): boolean {
  return (
    layerId.includes("vegetation") ||
    layerId.includes("agricultural") ||
    layerId.includes("agriculture") ||
    (layerId.includes("landuse") &&
      !layerId.includes("park") &&
      !layerId.includes("forest") &&
      !layerId.includes("wood"))
  );
}

function _applyFallbackFillLayerStyle({
  map,
  layerId,
}: {
  map: MapLibreMap;
  layerId: string;
}): void {
  if (
    layerId.includes("water") &&
    !map.getPaintProperty(layerId, "fill-color")
  ) {
    map.setPaintProperty(layerId, "fill-color", mapSemanticColors.water);
  }
  if (layerId.includes("park")) {
    map.setPaintProperty(layerId, "fill-color", mapSemanticColors.park);
  }
  if (layerId.includes("forest")) {
    map.setPaintProperty(layerId, "fill-color", mapSemanticColors.forest);
  }
  if (layerId.includes("wood")) {
    map.setPaintProperty(layerId, "fill-color", mapSemanticColors.wood);
  }
  if (_isFallbackLanduseFill(layerId)) {
    map.setPaintProperty(layerId, "fill-color", mapSemanticColors.landuse);
  }
  if (layerId.includes("building")) {
    map.setPaintProperty(layerId, "fill-color", mapSemanticColors.building);
    if (map.getPaintProperty(layerId, "fill-outline-color") !== undefined) {
      map.setPaintProperty(
        layerId,
        "fill-outline-color",
        mapSemanticColors.buildingOutline,
      );
    }
  }
}

function _applyFallbackLayerStyle({
  map,
  layer,
}: {
  map: MapLibreMap;
  layer: LayerSpecification;
}): void {
  const layerId = layer.id;
  if (
    layer.type === "line" &&
    (layerId.includes("road") || layerId.includes("highway"))
  ) {
    const roadColor = _getFallbackRoadColor(layerId);
    if (roadColor !== undefined) {
      map.setPaintProperty(layerId, "line-color", roadColor);
    }
  }
  if (layer.type === "fill") {
    _applyFallbackFillLayerStyle({ map, layerId });
  }
}

/**
 * Applies Avandar custom colors to a MapLibre map instance.
 * This function modifies layer paint properties to use the custom color
 * palette.
 */
export function applyMapStyles(map: MapLibreMap): void {
  _applyExactLayerStyles(map);
  const allLayers = map.getStyle().layers;
  if (allLayers) {
    allLayers.forEach((layer) => {
      _applyFallbackLayerStyle({ map, layer });
    });
  }
}
