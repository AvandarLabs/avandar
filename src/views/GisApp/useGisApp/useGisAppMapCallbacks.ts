import { propEq } from "@avandar/utils";
import { useCallback } from "react";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type {
  MapFeatureClickHandler,
  PointHit,
} from "@/views/GisApp/MapCanvas/useLatestMapValues";
import type { useAvaMapEditor } from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";
import type {
  PointGroup,
  useFeatureInspector,
} from "@/views/GisApp/useFeatureInspector";

type MapCallbackOptions = Readonly<{
  editor: ReturnType<typeof useAvaMapEditor>;
  openLayerSettings: () => void;
  featureInspector: ReturnType<typeof useFeatureInspector>;
  mapConfig: AvaMapConfig.T;
  setSelectedLayerId: (layerId: MapLayer.Id | undefined) => void;
  setIsAnnotationRowSelected: (isSelected: boolean) => void;
  setSelectedAnnotationFeatureId: (
    featureId: AvaMapConfig.AnnotationFeatureId | undefined,
  ) => void;
}>;

/** Map canvas callbacks that update the model and selection. */
export type GisAppMapCallbacks = {
  onMapFeatureClick: MapFeatureClickHandler;
  onMapClusterClick: (cluster: ClusterSelection) => void;
  onMapViewChange: (view: AvaMapConfig.ViewState) => void;
};

function _isAnnotationRenderedLayer(renderedLayerId: string): boolean {
  return (
    renderedLayerId === MapLayerIds.annotationFillLayer ||
    renderedLayerId === MapLayerIds.annotationLineLayer ||
    renderedLayerId === MapLayerIds.annotationSymbolLayer
  );
}

function _selectAnnotationFromClick(
  options: MapCallbackOptions & { feature: GeoJSON.Feature },
): void {
  const featureId = options.feature.properties?.id;
  if (typeof featureId !== "string") {
    return;
  }
  options.setSelectedAnnotationFeatureId(
    featureId as AvaMapConfig.AnnotationFeatureId,
  );
  options.setIsAnnotationRowSelected(true);
  options.setSelectedLayerId(undefined);
  options.openLayerSettings();
}

/** Maps each paint id a layer's points can be drawn with to that layer. */
function _getPointOwners(
  layers: readonly MapLayer.T[],
): Map<string, MapLayer.Id> {
  return new Map(
    layers.flatMap((layer) => {
      return [
        [MapLayerIds.toLayerId(layer.id), layer.id],
        [MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id), layer.id],
      ];
    }),
  );
}

/**
 * Groups hits by owning layer in hit order, keeping one copy of each row a
 * layer rendered more than once. Hits without an id are all kept.
 */
function _getPointGroups(
  options: Readonly<{
    layers: readonly MapLayer.T[];
    hits: readonly PointHit[];
  }>,
): PointGroup[] {
  const owners = _getPointOwners(options.layers);
  const groups = new Map<
    MapLayer.Id,
    { features: GeoJSON.Feature[]; ids: Set<string | number> }
  >();
  options.hits.forEach(({ feature, renderedLayerId }) => {
    const layerId = owners.get(renderedLayerId);
    if (layerId === undefined) {
      return;
    }
    const group = groups.get(layerId) ?? { features: [], ids: new Set() };
    groups.set(layerId, group);
    if (feature.id !== undefined) {
      if (group.ids.has(feature.id)) {
        return;
      }
      group.ids.add(feature.id);
    }
    group.features.push(feature);
  });
  return Array.from(groups, ([layerId, { features }]) => {
    const owner = options.layers.find(propEq("id", layerId));
    return { layerId, dataSource: owner?.source.dataSource, features };
  });
}

function _selectLayerFromClick(
  options: MapCallbackOptions & {
    feature: GeoJSON.Feature;
    renderedLayerId: string;
    additionalPoints: readonly PointHit[];
  },
): void {
  const { feature, renderedLayerId, additionalPoints } = options;
  const { layers } = options.mapConfig;
  const layerId = _getPointOwners(layers).get(renderedLayerId);
  if (layerId === undefined) {
    return;
  }
  options.setIsAnnotationRowSelected(false);
  options.setSelectedAnnotationFeatureId(undefined);
  options.setSelectedLayerId(layerId);
  const groups =
    feature.geometry.type === "Point" || feature.geometry.type === "MultiPoint"
      ? _getPointGroups({
          layers,
          hits: [{ feature, renderedLayerId }, ...additionalPoints],
        })
      : [];
  const rowCount = groups.reduce((count, group) => {
    return count + group.features.length;
  }, 0);
  if (rowCount > 1) {
    options.featureInspector.onPointGroupsClick(groups);
    return;
  }
  options.featureInspector.onFeatureClick(feature);
}

function _selectLayerFromCluster(
  options: MapCallbackOptions & { cluster: ClusterSelection },
): void {
  const { cluster } = options;
  const layer = options.mapConfig.layers.find((candidate) => {
    return MapLayerIds.toLayerId(candidate.id) === cluster.layerId;
  });
  if (!layer) {
    return;
  }
  options.setIsAnnotationRowSelected(false);
  options.setSelectedAnnotationFeatureId(undefined);
  options.setSelectedLayerId(layer.id);
  options.featureInspector.onClusterClick(cluster);
}

/** Updates the model and selection in response to map canvas interactions. */
export function useGisAppMapCallbacks(
  options: MapCallbackOptions,
): GisAppMapCallbacks {
  const onMapViewChange = useCallback(
    (view: AvaMapConfig.ViewState) => {
      options.editor.updateConfig((current) => {
        return { ...current, view };
      });
    },
    [options.editor],
  );
  const onMapFeatureClick = useCallback<MapFeatureClickHandler>(
    (feature, renderedLayerId, additionalPoints = []) => {
      if (_isAnnotationRenderedLayer(renderedLayerId)) {
        _selectAnnotationFromClick({ ...options, feature });
        return;
      }
      _selectLayerFromClick({
        ...options,
        feature,
        renderedLayerId,
        additionalPoints,
      });
    },
    [options],
  );
  const onMapClusterClick = useCallback(
    (cluster: ClusterSelection) => {
      _selectLayerFromCluster({ ...options, cluster });
    },
    [options],
  );

  return { onMapFeatureClick, onMapClusterClick, onMapViewChange };
}
