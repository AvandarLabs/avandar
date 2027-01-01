import { useEffect, useRef } from "react";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type { MapToolMode } from "@/views/GisApp/tools/MapToolMode.types";
import type { RefObject } from "react";

/** A point under a click, with the MapLibre layer that rendered it. */
export type PointHit = {
  feature: GeoJSON.Feature;
  renderedLayerId: string;
};

/**
 * Receives a feature together with the MapLibre layer that rendered it.
 *
 * A map click on a point also passes `additionalPoints`, the individual Point
 * features under the topmost one, so a handler can offer every row at that
 * spot. They can include text annotations, so a handler must match each
 * `renderedLayerId` to a layer before treating a hit as that layer's row.
 */
export type MapFeatureClickHandler = (
  feature: GeoJSON.Feature,
  renderedLayerId: string,
  additionalPoints?: readonly PointHit[],
) => void;

/** Receives the identity of a clicked cluster. */
export type MapClusterClickHandler = (cluster: ClusterSelection) => void;

/** Latest values read by listeners that are registered once per map. */
export type LatestMapValues = {
  basemapRef: RefObject<AvaMapConfig.Basemap>;
  interactiveLayerIdsRef: RefObject<readonly string[]>;
  onFeatureClickRef: RefObject<MapFeatureClickHandler>;
  onClusterClickRef: RefObject<MapClusterClickHandler>;
  mapToolModeRef: RefObject<MapToolMode>;
};

type UseLatestMapValuesOptions = {
  basemap: AvaMapConfig.Basemap;
  interactiveLayerIds: readonly string[];
  onFeatureClick: MapFeatureClickHandler;
  onClusterClick: MapClusterClickHandler;
  mapToolMode: MapToolMode;
};

/** Keeps map-listener inputs current without re-registering the listeners. */
export function useLatestMapValues({
  basemap,
  interactiveLayerIds,
  onFeatureClick,
  onClusterClick,
  mapToolMode,
}: UseLatestMapValuesOptions): LatestMapValues {
  const basemapRef = useRef(basemap);
  const interactiveLayerIdsRef = useRef(interactiveLayerIds);
  const onFeatureClickRef = useRef(onFeatureClick);
  const onClusterClickRef = useRef(onClusterClick);
  const mapToolModeRef = useRef(mapToolMode);
  useEffect(
    function syncLatestMapValues() {
      basemapRef.current = basemap;
      interactiveLayerIdsRef.current = interactiveLayerIds;
      onFeatureClickRef.current = onFeatureClick;
      onClusterClickRef.current = onClusterClick;
      mapToolModeRef.current = mapToolMode;
    },
    [basemap, interactiveLayerIds, mapToolMode, onClusterClick, onFeatureClick],
  );
  return {
    basemapRef,
    interactiveLayerIdsRef,
    onFeatureClickRef,
    onClusterClickRef,
    mapToolModeRef,
  };
}
