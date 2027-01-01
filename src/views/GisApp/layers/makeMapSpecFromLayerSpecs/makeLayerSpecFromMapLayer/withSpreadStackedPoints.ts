import { propEq } from "@avandar/utils";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { CLUSTER_MAX_ZOOM } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer.constants";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { spreadStackedPoints } from "@/views/GisApp/layers/spreadStackedPoints/spreadStackedPoints";
import type {
  MapLayerSpec,
  MapSpec,
} from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/MapSpec.types";

/** The lowest zoom at which a clustered layer draws every point alone. */
const UNCLUSTERED_MIN_ZOOM = CLUSTER_MAX_ZOOM + 1;

/**
 * The radius of one drawn mark, or `undefined` when the symbology draws no
 * per-row marks. Proportional symbols use their largest size, so the fan-out
 * spacing allows for the biggest mark's fill. Spacing follows the radius
 * alone: outlines are drawn outside it, so outlines wider than half of
 * `SPREAD_GAP_PX` can overlap.
 */
function _getDrawnMarkRadiusPx(
  symbology: MapLayer.Symbology,
): number | undefined {
  if (symbology.type === "circle") {
    return symbology.radius;
  }
  if (symbology.type === "proportionalSymbol") {
    return symbology.maxRadius;
  }
  if (symbology.type === "cluster") {
    return MapLayer.defaultSymbolRadius;
  }
  return undefined;
}

/**
 * A clustered layer's spec with its stacked lone points swapped, past the
 * cluster zoom, for a fanned-out copy drawn from its own source. Clusters
 * keep counting true positions.
 */
function _withSpreadPointLayer(
  options: Readonly<{
    layer: MapLayer.T;
    spec: MapSpec;
    spreadCollection: GeoJSON.FeatureCollection;
  }>,
): MapSpec {
  const { layer, spec } = options;
  const unclusteredLayerSpec = spec.layers.find(
    propEq("id", MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id)),
  );
  if (!unclusteredLayerSpec) {
    return spec;
  }
  const spreadSourceId = MapLayerIds.toSpreadSourceId(layer.id);
  const spreadLayerSpec: MapLayerSpec = {
    id: MapLayerIds.getSpreadLayerIdFromLayerId(layer.id),
    type: "circle",
    source: spreadSourceId,
    paint: unclusteredLayerSpec.paint,
    ...(unclusteredLayerSpec.layout
      ? { layout: unclusteredLayerSpec.layout }
      : {}),
    minzoom: UNCLUSTERED_MIN_ZOOM,
  };
  return {
    sources: {
      ...spec.sources,
      [spreadSourceId]: { type: "geojson", data: options.spreadCollection },
    },
    layers: spec.layers.flatMap((layerSpec): MapLayerSpec[] => {
      return layerSpec === unclusteredLayerSpec
        ? [{ ...layerSpec, maxzoom: UNCLUSTERED_MIN_ZOOM }, spreadLayerSpec]
        : [layerSpec];
    }),
  };
}

type WithSpreadStackedPointsOptions = {
  layer: MapLayer.T;
  spec: MapSpec;
  featureCollection: GeoJSON.FeatureCollection;
  paintsAsClusters: boolean;
  isAggregated: boolean;
};

/**
 * Fans out a layer's stacked points in its map spec when the layer asks for
 * it. It runs on features the sensitivity policy already placed, so a
 * displaced layer fans out around its displaced point. Aggregate-only
 * layers and DuckDB-aggregated cells draw no per-row marks and are left as
 * they are, and so is every layer whose points are all apart.
 *
 * An unclustered layer draws the fanned-out positions directly. A clustered
 * layer keeps clustering true positions, so every cluster counts the rows
 * really there. Rows at one position always share a cluster up to the
 * cluster zoom; past it, a fanned-out copy replaces the stacked lone points.
 *
 * @param options.spec The spec built for the layer's true positions.
 * @param options.featureCollection The features that spec draws.
 * @returns The spec, with stacked points fanned out when they should be.
 */
export function withSpreadStackedPoints(
  options: Readonly<WithSpreadStackedPointsOptions>,
): MapSpec {
  const { layer, spec, featureCollection } = options;
  const markRadiusPx = _getDrawnMarkRadiusPx(layer.symbology);
  if (
    layer.spreadsStackedPoints !== true ||
    layer.sensitivity.mode === "aggregateOnly" ||
    options.isAggregated ||
    markRadiusPx === undefined
  ) {
    return spec;
  }
  const spreadCollection = spreadStackedPoints({
    featureCollection,
    symbolRadiusPx: markRadiusPx,
  });
  if (spreadCollection === featureCollection) {
    return spec;
  }
  if (options.paintsAsClusters) {
    return _withSpreadPointLayer({ layer, spec, spreadCollection });
  }
  return {
    ...spec,
    sources: {
      ...spec.sources,
      [MapLayerIds.toSourceId(layer.id)]: {
        type: "geojson",
        data: spreadCollection,
      },
    },
  };
}
