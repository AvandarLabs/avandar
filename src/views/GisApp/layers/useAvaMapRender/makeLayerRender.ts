import { isDefined, propEq } from "@avandar/utils";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { PointAggregateProperties } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import { DisputedBoundary } from "@/views/GisApp/layers/DisputedBoundary/DisputedBoundary";
import { getBoundsFromFeatureCollection } from "@/views/GisApp/layers/getBoundsFromFeatureCollection/getBoundsFromFeatureCollection";
import { getLayerStatsFromFeatureCollection } from "@/views/GisApp/layers/getLayerStatsFromFeatureCollection/getLayerStatsFromFeatureCollection";
import { makeLayerSpecFromMapLayer } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { classifyLayerGeometry } from "@/views/GisApp/layers/useAvaMapRender/classifyLayerGeometry/classifyLayerGeometry";
import { getPaintValueColumnName } from "@/views/GisApp/layers/useAvaMapRender/getPaintValueColumnName";
import { makeLayerViewState } from "@/views/GisApp/layers/useAvaMapRender/makeLayerViewState";
import type { PointAggregation } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.types";
import type {
  createLayerGeometryCache,
  LayerGeometry,
} from "@/views/GisApp/layers/createLayerGeometryCache/createLayerGeometryCache";
import type { MapBounds } from "@/views/GisApp/layers/getBoundsFromFeatureCollection/getBoundsFromFeatureCollection";
import type { MapSpec } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/MapSpec.types";
import type { MapLayerDataResult } from "@/views/GisApp/layers/MapLayerDataResult.types";
import type { MapLayerViewState } from "@/views/GisApp/layers/MapLayerViewState.types";
import type { LayerLegendUpdate } from "@/views/GisApp/layers/PersistedLayerLegends/PersistedLayerLegends";
import type { MapLayerQueryState } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData";

/** Everything the map needs to draw, hit-test, and describe one layer. */
export type LayerRender = {
  layerId: MapLayer.Id;
  layerSpec: MapSpec | undefined;
  /** The features this layer draws, after sensitivity and classification. */
  featureCollection: GeoJSON.FeatureCollection;
  interactiveLayerIds: string[];
  viewState: MapLayerViewState;
  bounds: MapBounds | undefined;
  legendUpdate: LayerLegendUpdate | undefined;
  /** The feature property that holds a category value the query computed. */
  categoryValueName: string | undefined;
  /** True when this layer actually draws a disputed or undetermined feature. */
  hasDrawnDisputedFeature: boolean;
};

function _makeRenderedLayerSpec(
  options: Readonly<{
    layer: MapLayer.T;
    geometry: LayerGeometry;
    isRendered: boolean;
    isAggregated: boolean;
  }>,
): MapSpec | undefined {
  const { layer, geometry, isRendered } = options;
  if (!isRendered) {
    return undefined;
  }
  const valueColumnName = getPaintValueColumnName(layer);
  return makeLayerSpecFromMapLayer({
    layer,
    featureCollection: geometry.featureCollection,
    stats: getLayerStatsFromFeatureCollection({
      featureCollection: geometry.featureCollection,
      valueColumnName,
    }),
    valueColumnName,
    isAggregated: options.isAggregated,
  });
}

/**
 * The feature properties a layer's geometry must carry.
 *
 * An aggregated layer's cells are painted from the counts they carry, and some
 * categorical layers from a category value computed in SQL, so those columns
 * have to survive the row-to-GeoJSON conversion even when the layer's popup
 * configuration names an explicit column list that cannot mention them.
 */
function _getPropertyColumnNames(options: {
  layer: MapLayer.T;
  queryState: MapLayerQueryState | undefined;
  isAggregated: boolean;
}): readonly string[] | "all" {
  const configured = MapLayer.toPropertyColumnNames(options.layer);
  if (configured === "all") {
    return configured;
  }
  return [
    ...configured,
    ...(options.isAggregated ? Object.values(PointAggregateProperties) : []),
    options.queryState?.data?.categoryValueName,
  ].filter(isDefined);
}

/**
 * Gets the hit-testable MapLibre ids produced by a rendered map layer.
 *
 * A cluster-painted layer draws its groups and its lone points in two separate
 * paint layers, so both have to be hit-testable or a click on a single-row cell
 * would fall through to the basemap. That applies to an aggregated layer too,
 * whichever point symbology it was authored with. A layer that fans out its
 * stacked lone points past the cluster zoom draws them in a third layer.
 */
function _getInteractiveLayerIds(options: {
  layer: MapLayer.T;
  layerSpec: MapSpec | undefined;
  isAggregated: boolean;
}): string[] {
  const { layer, layerSpec } = options;
  if (!layerSpec || layer.symbology.type === "heatmap") {
    return [];
  }
  const spreadLayerId = MapLayerIds.getSpreadLayerIdFromLayerId(layer.id);
  const spreadLayerIds = layerSpec.layers.some(propEq("id", spreadLayerId))
    ? [spreadLayerId]
    : [];
  if (layer.symbology.type === "cluster" || options.isAggregated) {
    return [
      MapLayerIds.toLayerId(layer.id),
      MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id),
      ...spreadLayerIds,
    ];
  }
  return [MapLayerIds.toLayerId(layer.id), ...spreadLayerIds];
}

type GetLayerGeometryOptions = {
  layer: MapLayer.T;
  binding: MapLayer.GeoBindingColumnNames | undefined;
  queryState: MapLayerQueryState | undefined;
  geometryCache: ReturnType<typeof createLayerGeometryCache>;
  isAggregated: boolean;
  jitterSalt: string;
};

/** Selects direct spatial or snapshot GeoJSON, or cached row conversion. */
function _getLayerGeometry(options: GetLayerGeometryOptions): LayerGeometry {
  const data = options.queryState?.data;
  if (data?.type === "spatial" || data?.type === "snapshot") {
    return {
      featureCollection: data.featureCollection,
      drops: [],
      error: undefined,
    };
  }
  return options.geometryCache.get({
    layerId: options.layer.id,
    binding: options.binding,
    sensitivity: options.layer.sensitivity,
    propertyColumnNames: _getPropertyColumnNames(options),
    jitterSalt: options.jitterSalt,
    rows:
      options.queryState?.data?.type === "rows"
        ? options.queryState.data.queryResult.data
        : undefined,
  });
}

/** How DuckDB aggregated the layer's points, when it did. */
function _getAggregation(
  data: MapLayerDataResult | undefined,
): PointAggregation | undefined {
  if (data?.type === "rows" || data?.type === "snapshot") {
    return data.aggregation;
  }
  return undefined;
}

type MakeLayerRenderInput = Readonly<{
  layer: MapLayer.T;
  layerQueryStates: ReadonlyMap<MapLayer.Id, MapLayerQueryState>;
  geometryCache: ReturnType<typeof createLayerGeometryCache>;
  jitterSalt: string;
}>;

type BuildRenderedViewStateOptions = {
  layer: MapLayer.T;
  geometry: LayerGeometry;
  queryState: MapLayerQueryState | undefined;
  aggregation: PointAggregation | undefined;
  valueDomain: readonly [number, number] | undefined;
};

function _buildRenderedViewState(
  options: Readonly<BuildRenderedViewStateOptions>,
): MapLayerViewState {
  const { layer, geometry, queryState, aggregation, valueDomain } = options;
  return {
    ...makeLayerViewState({
      layer,
      hasBinding: layer.geoBinding !== undefined,
      geometry,
      queryState,
      audit:
        queryState?.data?.type === "rows" ? queryState.data.audit : undefined,
      aggregation,
    }),
    classifiedValueDomain: valueDomain,
    isAggregated: queryState?.data ? aggregation !== undefined : undefined,
  };
}

function _hasDisputedDrawnFeature({
  layer,
  featureCollection,
  isRendered,
}: {
  layer: MapLayer.T;
  featureCollection: GeoJSON.FeatureCollection;
  isRendered: boolean;
}): boolean {
  return (
    isRendered &&
    DisputedBoundary.hasDrawnDisputedFeature({
      values: layer.disputedStatusValues,
      featureCollection,
    })
  );
}

function _getClassifiedLayerGeometry(options: {
  input: MakeLayerRenderInput;
  queryState: MapLayerQueryState | undefined;
  isAggregated: boolean;
}): ReturnType<typeof classifyLayerGeometry> {
  const { layer, geometryCache, jitterSalt } = options.input;
  const rawGeometry = _getLayerGeometry({
    layer,
    binding: MapLayer.toGeoBinding(layer),
    queryState: options.queryState,
    geometryCache,
    isAggregated: options.isAggregated,
    jitterSalt,
  });
  // A snapshot's features were classified when it was published. Classifying
  // them again could disagree with the legend saved beside them.
  if (options.queryState?.data?.type === "snapshot") {
    return {
      geometry: rawGeometry,
      legendUpdate: undefined,
      valueDomain: undefined,
    };
  }
  return classifyLayerGeometry({
    layer,
    geometry: rawGeometry,
    hasQueryData: options.queryState?.data !== undefined,
    categoryValueName: options.queryState?.data?.categoryValueName,
  });
}

/**
 * Derives all rendering state for one configured map layer.
 *
 * `jitterSalt` is the map's secret key for displacing a jittered lat/lng
 * layer's points. It must come from the map row, never from published output.
 */
export function makeLayerRender(input: MakeLayerRenderInput): LayerRender {
  const { layer, layerQueryStates } = input;
  const queryState = layerQueryStates.get(layer.id);
  const aggregation = _getAggregation(queryState?.data);
  const isAggregated = aggregation !== undefined;
  const { geometry, legendUpdate, valueDomain } = _getClassifiedLayerGeometry({
    input,
    queryState,
    isAggregated,
  });
  const viewState = _buildRenderedViewState({
    layer,
    geometry,
    queryState,
    aggregation,
    valueDomain,
  });
  const isRendered = layer.isVisible && viewState.status === "ready";
  const layerSpec = _makeRenderedLayerSpec({
    layer,
    geometry,
    isRendered,
    isAggregated,
  });
  return {
    layerId: layer.id,
    layerSpec,
    featureCollection: geometry.featureCollection,
    interactiveLayerIds: _getInteractiveLayerIds({
      layer,
      layerSpec,
      isAggregated,
    }),
    viewState,
    bounds: getBoundsFromFeatureCollection(geometry.featureCollection),
    legendUpdate,
    categoryValueName: queryState?.data?.categoryValueName,
    hasDrawnDisputedFeature: _hasDisputedDrawnFeature({
      layer,
      featureCollection: geometry.featureCollection,
      isRendered,
    }),
  };
}
