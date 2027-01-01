import { isDefined, prop } from "@avandar/utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { GeocodeBiasBox } from "@sbfn/geocode/GeocoderProvider.types";
import type { Map as MapLibreMap } from "maplibre-gl";

function _getValidBounds(map: MapLibreMap): GeocodeBiasBox | undefined {
  const bounds = map.getBounds();
  const west = bounds.getWest();
  const south = bounds.getSouth();
  const east = bounds.getEast();
  const north = bounds.getNorth();
  if (
    [west, south, east, north].every(Number.isFinite) &&
    west >= -180 &&
    east <= 180 &&
    south >= -90 &&
    north <= 90 &&
    west < east &&
    south < north &&
    east - west < 360
  ) {
    return { west, south, east, north };
  }
  return undefined;
}

function _getEligibleStyleLayers({
  app,
  map,
}: Readonly<{
  app: Pick<GisAppState, "mapConfig" | "layerViewStates">;
  map: MapLibreMap;
}>) {
  const sourceIds = new Set(
    app.mapConfig.layers
      .filter((layer) => {
        return (
          layer.isVisible &&
          app.layerViewStates.get(layer.id)?.status === "ready"
        );
      })
      .flatMap((layer) => {
        // Past the cluster zoom, fanned-out points draw from their own source.
        return [
          MapLayerIds.toSourceId(layer.id),
          MapLayerIds.toSpreadSourceId(layer.id),
        ];
      }),
  );
  if (sourceIds.size === 0) {
    return [];
  }
  // Read layer metadata directly to avoid serializing the GeoJSON sources.
  return map
    .getLayersOrder()
    .map((id) => {
      return map.getLayer(id);
    })
    .filter(isDefined)
    .filter((layer) => {
      return sourceIds.has(layer.source);
    });
}

/**
 * Prefers the current view only when it contains a rendered dataset feature.
 * An unavailable or ambiguous viewport leaves the search worldwide.
 */
export function getAddressSearchBiasFromGisAppState(
  app: Pick<GisAppState, "mapInstance" | "mapConfig" | "layerViewStates">,
): GeocodeBiasBox | undefined {
  const { mapRef, styleLoadCount, isStyleSwapPendingRef } = app.mapInstance;
  const map = mapRef.current;
  if (!map || styleLoadCount === 0 || isStyleSwapPendingRef.current) {
    return undefined;
  }
  try {
    if (!map.isStyleLoaded()) {
      return undefined;
    }
    const styleLayers = _getEligibleStyleLayers({ app, map });
    if (styleLayers.length === 0) {
      return undefined;
    }
    const biasBox = _getValidBounds(map);
    const layerIds = styleLayers.map(prop("id"));
    if (
      !biasBox ||
      map.queryRenderedFeatures({ layers: layerIds }).length === 0
    ) {
      return undefined;
    }
    if (
      mapRef.current !== map ||
      isStyleSwapPendingRef.current ||
      !map.isStyleLoaded() ||
      !styleLayers.every((layer) => {
        return map.getLayer(layer.id) === layer;
      })
    ) {
      return undefined;
    }
    return biasBox;
  } catch {
    // Style transitions can invalidate a layer or remove the map mid-query.
    return undefined;
  }
}
