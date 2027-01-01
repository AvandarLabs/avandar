import { where } from "@avandar/utils";
import { useMemo } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { createMapOverlayFromMapConfig } from "@/views/GisApp/layers/createMapOverlayFromMapConfig";
import { getQueryLayersFromMapLayers } from "@/views/GisApp/layers/getQueryLayersFromMapLayers/getQueryLayersFromMapLayers";
import { PersistedLayerLegends } from "@/views/GisApp/layers/PersistedLayerLegends/PersistedLayerLegends";
import { useAvaMapRender } from "@/views/GisApp/layers/useAvaMapRender/useAvaMapRender";
import { useMapLayersData } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData";
import { useRenderedMapConfigs } from "@/views/GisApp/layers/useRenderedMapConfigs/useRenderedMapConfigs";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LayerLegendUpdate } from "@/views/GisApp/layers/PersistedLayerLegends/PersistedLayerLegends";
import type { AvaMapRender } from "@/views/GisApp/layers/useAvaMapRender/useAvaMapRender";
import type { MapLayerQueryState } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData";

/** Loaded layer data plus the renderable map specification. */
export type MapLayerRendering = AvaMapRender & {
  layerFeatureCollections: Map<MapLayer.Id, GeoJSON.FeatureCollection>;

  /**
   * Each layer's derived legend, fingerprinted for the layers of the config
   * passed in rather than the copies drawn with extra columns, so the editor
   * can persist it with `PersistedLayerLegends`.
   */
  legendUpdates: Map<MapLayer.Id, LayerLegendUpdate>;

  /**
   * The config the layers were drawn from, before places columns: layers of
   * datasets with location settings carry their spread default and
   * `location_match`. A read-only viewer builds its popups from it.
   */
  locatedMapConfig: AvaMapConfig.T;
};

/** Collects already-loaded spatial FeatureCollections, keyed by layer. */
function _getSpatialFeatureCollections(
  layerQueryStates: ReadonlyMap<MapLayer.Id, MapLayerQueryState>,
): Map<MapLayer.Id, GeoJSON.FeatureCollection> {
  const collections = new Map<MapLayer.Id, GeoJSON.FeatureCollection>();
  layerQueryStates.forEach((state, layerId) => {
    if (state.data?.type === "spatial") {
      collections.set(layerId, state.data.featureCollection);
    }
  });
  return collections;
}

type UseMapLayerRenderingOptions = Readonly<{
  mapConfig: AvaMapConfig.T;
  workspaceId: Workspace.Id;
  view: AvaMapConfig.ViewState;
  /** The map's secret displacement salt (`AvaMap.T["jitterSalt"]`). */
  jitterSalt: string;
  hiddenAnnotationFeatureIds?: readonly AvaMapConfig.AnnotationFeatureId[];
}>;

type UseSavedMapRenderOptions = {
  mapConfig: AvaMapConfig.T;
  renderedMapConfig: AvaMapConfig.T;
  layerQueryStates: ReadonlyMap<MapLayer.Id, MapLayerQueryState>;
  hiddenAnnotationFeatureIds:
    | readonly AvaMapConfig.AnnotationFeatureId[]
    | undefined;
  jitterSalt: string;
};

/**
 * Draws `renderedMapConfig` and fingerprints each derived legend for its layer
 * in `mapConfig`, the config the render-only copy was made from. Called only
 * by `useMapLayerRendering`.
 */
function useSavedMapRender(
  options: Readonly<UseSavedMapRenderOptions>,
): AvaMapRender {
  const { mapConfig, renderedMapConfig } = options;
  const rendering = useAvaMapRender({
    layerQueryStates: options.layerQueryStates,
    mapConfig: renderedMapConfig,
    hiddenAnnotationFeatureIds: options.hiddenAnnotationFeatureIds,
    jitterSalt: options.jitterSalt,
  });
  const legendUpdates = useMemo(() => {
    return PersistedLayerLegends.getLegendUpdatesForMapConfig({
      legendUpdates: rendering.legendUpdates,
      sourceConfig: renderedMapConfig,
      targetConfig: mapConfig,
    });
  }, [rendering.legendUpdates, renderedMapConfig, mapConfig]);
  return { ...rendering, legendUpdates };
}

/**
 * Runs every layer's query and derives the map spec from the results. Layers
 * of datasets with location settings spread stacked points by default and
 * load `location_match`, places layers also load `place_id`, exact layers
 * query the extra columns their popup and rings need, and displaced points
 * are keyed by `jitterSalt`. The GIS editor and the read-only map viewer both
 * draw through this, so the same map cannot render differently in the two
 * places.
 */
export function useMapLayerRendering(
  options: UseMapLayerRenderingOptions,
): MapLayerRendering {
  const [datasets = []] = DatasetClient.useGetAll(
    where("workspace_id", "eq", options.workspaceId),
  );
  const [datasetColumns = []] = DatasetColumnClient.useGetAll(
    where("workspace_id", "eq", options.workspaceId),
  );
  const zoomBand = Math.max(0, Math.min(24, Math.floor(options.view.zoom)));
  const simplificationReferenceLatitude = useMemo(() => {
    return options.view.center[1];
    // Capture latitude only when a new integer zoom band begins.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [zoomBand]);
  const { locatedMapConfig, renderedMapConfig } = useRenderedMapConfigs({
    mapConfig: options.mapConfig,
    workspaceId: options.workspaceId,
    datasetColumns,
  });
  const queryLayers = useMemo(() => {
    return getQueryLayersFromMapLayers(renderedMapConfig.layers);
  }, [renderedMapConfig.layers]);
  const layerQueryStates = useMapLayersData({
    layers: queryLayers,
    workspaceId: options.workspaceId,
    zoom: options.view.zoom,
    simplificationReferenceLatitude,
    datasets,
    datasetColumns,
    overlay: createMapOverlayFromMapConfig(options.mapConfig),
    jitterSalt: options.jitterSalt,
  });
  const rendering = useSavedMapRender({
    layerQueryStates,
    mapConfig: options.mapConfig,
    renderedMapConfig,
    hiddenAnnotationFeatureIds: options.hiddenAnnotationFeatureIds,
    jitterSalt: options.jitterSalt,
  });
  return {
    ...rendering,
    layerFeatureCollections: _getSpatialFeatureCollections(layerQueryStates),
    locatedMapConfig,
  };
}
