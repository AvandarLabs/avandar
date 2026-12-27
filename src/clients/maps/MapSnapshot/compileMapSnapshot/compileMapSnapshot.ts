import { noop, prop, propEq } from "@avandar/utils";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getBoundLocationColumnIdsFromLayer } from "@/clients/maps/getForbiddenMapPropertyNames/getBoundLocationColumnIdsFromLayer";
import { getForbiddenMapPropertyNames } from "@/clients/maps/getForbiddenMapPropertyNames/getForbiddenMapPropertyNames";
import { getMapLayerColumnNameById } from "@/clients/maps/getMapLayerColumnNameById/getMapLayerColumnNameById";
import { applySnapshotSensitivity } from "@/clients/maps/MapSnapshot/compileMapSnapshot/applySnapshotSensitivity";
import { cutSnapshotFeatureProperties } from "@/clients/maps/MapSnapshot/compileMapSnapshot/cutSnapshotFeatureProperties";
import { createPublicMapConfigFromMapConfig } from "@/clients/maps/MapSnapshot/createPublicMapConfigFromMapConfig/createPublicMapConfigFromMapConfig";
import { isColorColumnHiddenFromPopup } from "@/clients/maps/MapSnapshot/isColorColumnHiddenFromPopup";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import { createLayerGeometryCache } from "@/views/GisApp/layers/createLayerGeometryCache/createLayerGeometryCache";
import { createMapOverlayFromMapConfig } from "@/views/GisApp/layers/createMapOverlayFromMapConfig";
import { getQueryLayersFromMapLayers } from "@/views/GisApp/layers/getQueryLayersFromMapLayers/getQueryLayersFromMapLayers";
import { MapLayerData } from "@/views/GisApp/layers/MapLayerData/MapLayerData";
import { PersistedLayerLegends } from "@/views/GisApp/layers/PersistedLayerLegends/PersistedLayerLegends";
import { getPaintValueColumnName } from "@/views/GisApp/layers/useAvaMapRender/getPaintValueColumnName";
import { makeLayerRender } from "@/views/GisApp/layers/useAvaMapRender/makeLayerRender";
import { runMapLayerQuery } from "@/views/GisApp/layers/useMapLayersData/runMapLayerQuery/runMapLayerQuery";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  MapSnapshot,
  MapSnapshotLayer,
} from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type { MapSnapshotPublishReason } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import type { MapLayerDataResult } from "@/views/GisApp/layers/MapLayerDataResult.types";
import type { LayerLegendUpdate } from "@/views/GisApp/layers/PersistedLayerLegends/PersistedLayerLegends";
import type { LayerRender } from "@/views/GisApp/layers/useAvaMapRender/makeLayerRender";
import type { MapLayerQueryContext } from "@/views/GisApp/layers/useMapLayersData/runMapLayerQuery/runMapLayerQuery";
import type { MapLayerQueryState } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData";

/**
 * Everything a layer query reads that the map config does not already say.
 * The layer stack and the overlay are derived from the config itself, so a
 * caller cannot publish layers queried without the map's area of interest,
 * time range, or spatial filters.
 */
export type MapSnapshotQueryContext = Omit<
  MapLayerQueryContext,
  "stack" | "overlay"
>;

type CompileMapSnapshotOptions = Readonly<{
  mapId: AvaMap.Id;
  mapName: string;
  mapConfig: AvaMapConfig.T;
  queryContext: MapSnapshotQueryContext;

  /** The workspace's places datasets, whose `place_id` never goes public. */
  placesDatasetIds: ReadonlySet<Dataset.Id>;
  signal?: AbortSignal;
}>;

type CompileLayerOptions = Readonly<{
  layer: MapLayer.T;
  context: MapLayerQueryContext;
  placesDatasetIds: ReadonlySet<Dataset.Id>;
  signal: AbortSignal | undefined;
}>;

type CompiledLayer = {
  snapshotLayer: MapSnapshotLayer;
  legendUpdate: LayerLegendUpdate | undefined;
};

function _makeReadyQueryState(data: MapLayerDataResult): MapLayerQueryState {
  return {
    data,
    isLoading: false,
    isRefreshing: false,
    error: undefined,
    refetch: noop,
  };
}

function _assertLayerRendered(
  options: Readonly<{ layer: MapLayer.T; render: LayerRender }>,
): void {
  if (options.render.viewState.status !== "error") {
    return;
  }
  throw (
    options.render.viewState.error ??
    new Error(
      `Cannot publish: map layer "${options.layer.name}" could not be drawn.`,
    )
  );
}

/** True when a layer's classified color reads a column that is never public. */
function _isColoredByPrivateColumn(
  options: Readonly<{
    layer: MapLayer.T;
    placesDatasetIds: ReadonlySet<Dataset.Id>;
  }>,
): boolean {
  const { layer, placesDatasetIds } = options;
  const colorColumnId = MapLayer.getClassifiedColorColumnId(layer);
  if (!colorColumnId) {
    return false;
  }
  const combined = [
    ...layer.source.queryColumns,
    ...(layer.source.sourceColumns ?? []),
  ];
  const colorColumn = combined.find(propEq("id", colorColumnId));
  const forbiddenNames = getForbiddenMapPropertyNames(layer, placesDatasetIds);
  const boundLocationIds = new Set(getBoundLocationColumnIdsFromLayer(layer));
  const boundBaseIds = new Set(
    combined
      .filter((column) => {
        return boundLocationIds.has(column.id);
      })
      .map(prop("baseColumn.id")),
  );
  return (
    boundLocationIds.has(colorColumnId) ||
    (colorColumn !== undefined &&
      (forbiddenNames.has(QueryColumn.getDerivedColumnName(colorColumn)) ||
        boundBaseIds.has(colorColumn.baseColumn.id)))
  );
}

/**
 * True when one column sets both a layer's symbol sizes and its color, and
 * the popup leaves that column out, so publishing the layer would disclose
 * the column's raw values.
 */
function _isSizedAndColoredByHiddenColumn(layer: MapLayer.T): boolean {
  const colorColumnId = MapLayer.getClassifiedColorColumnId(layer);
  const colorColumnName = colorColumnId
    ? getMapLayerColumnNameById(layer, colorColumnId)
    : undefined;
  // A color column the query no longer reads has no name, and neither does
  // the size of a layer that is not sized by a column. They are not a match.
  return (
    colorColumnName !== undefined &&
    isColorColumnHiddenFromPopup(layer) &&
    colorColumnName === getPaintValueColumnName(layer)
  );
}

/** Stops the publish when any layer is refused, and names every such layer. */
function _assertNoRefusedLayers({
  refusedLayers,
  reason,
  options,
}: {
  refusedLayers: readonly MapLayer.T[];
  reason: MapSnapshotPublishReason;
  options: CompileMapSnapshotOptions;
}): void {
  if (refusedLayers.length > 0) {
    throw new MapSnapshotPublishError({
      reason,
      mapId: options.mapId,
      mapName: options.mapName,
      layerNames: refusedLayers.map(prop("name")),
    });
  }
}

/**
 * Stops the publish when any layer's color would make private values public:
 * a location column or a places layer's `place_id`, whose values would be
 * listed in the layer's categories and legend, or a column the popup leaves
 * out that also sizes the layer's symbols. The error names every layer
 * refused for the same reason, so the author can fix them all at once.
 */
function _assertColorsPublishable({
  layers,
  options,
}: {
  layers: readonly MapLayer.T[];
  options: CompileMapSnapshotOptions;
}): void {
  _assertNoRefusedLayers({
    refusedLayers: layers.filter((layer) => {
      return _isColoredByPrivateColumn({
        layer,
        placesDatasetIds: options.placesDatasetIds,
      });
    }),
    reason: "colorsByPrivateColumn",
    options,
  });
  _assertNoRefusedLayers({
    refusedLayers: layers.filter(_isSizedAndColoredByHiddenColumn),
    reason: "sizesAndColorsByHiddenColumn",
    options,
  });
}

/** Queries, draws, protects, and cuts one layer the way the viewer sees it. */
async function _compileLayer(
  options: CompileLayerOptions,
): Promise<CompiledLayer> {
  const { layer, context } = options;
  const data = await runMapLayerQuery({
    layer,
    context,
    signal: options.signal,
  });
  const render = makeLayerRender({
    layer,
    layerQueryStates: new Map([[layer.id, _makeReadyQueryState(data)]]),
    geometryCache: createLayerGeometryCache(),
    jitterSalt: context.jitterSalt,
  });
  _assertLayerRendered({ layer, render });
  const protectedFeatures = applySnapshotSensitivity({
    layer,
    stack: context.stack,
    featureCollection: render.featureCollection,
  });
  const aggregation = data.type === "rows" ? data.aggregation : undefined;
  return {
    snapshotLayer: {
      layerId: layer.id,
      featureCollection: cutSnapshotFeatureProperties({
        layer,
        featureCollection: protectedFeatures,
        placesDatasetIds: options.placesDatasetIds,
        isAggregated: aggregation !== undefined,
      }),
      aggregation,
    },
    legendUpdate: render.legendUpdate,
  };
}

/**
 * The visible layers a viewer would draw. A layer that cannot compile (no
 * source or no binding yet) draws nothing on the live map either, so it is
 * left out. A layer whose saved filters are not hydrated would run without
 * them, so it stops the publish instead.
 */
function _getPublishableLayers(stack: readonly MapLayer.T[]): MapLayer.T[] {
  return stack.filter((layer) => {
    if (!layer.isVisible || !MapLayerData.isQueryable(layer, stack)) {
      return false;
    }
    if (!MapLayerData.hasReadySourceFilters({ layer, stack })) {
      throw new Error(
        `Cannot publish: map layer "${layer.name}" has filters that are not loaded.`,
      );
    }
    return true;
  });
}

async function _compileVisibleLayers(
  options: CompileMapSnapshotOptions,
): Promise<CompiledLayer[]> {
  const stack = getQueryLayersFromMapLayers(options.mapConfig.layers);
  const context: MapLayerQueryContext = {
    ...options.queryContext,
    stack,
    overlay: createMapOverlayFromMapConfig(options.mapConfig),
  };
  const publishableLayers = _getPublishableLayers(stack);
  _assertColorsPublishable({ layers: publishableLayers, options });
  const compiledLayers: CompiledLayer[] = [];
  for (const layer of publishableLayers) {
    // Layers compile one at a time so DuckDB holds one layer's rows at once.
    compiledLayers.push(
      await _compileLayer({
        layer,
        context,
        placesDatasetIds: options.placesDatasetIds,
        signal: options.signal,
      }),
    );
  }
  return compiledLayers;
}

/**
 * Compiles a map into what a public page may show. Every visible layer runs
 * through the query and render path the live map uses, against the whole
 * layer stack as its queries see it (so spatial filters, buffers, and a
 * popup set to all fields behave as they do live) and the map's saved area
 * of interest and time range. Its sensitivity policy is checked again, its
 * properties are cut to its popup, its legend is baked in, and the config
 * keeps only the published layers, without their source queries, dataset
 * column metadata, or displacement radius.
 *
 * Displaced points are keyed by `queryContext.jitterSalt`, the map's secret
 * salt. It is read but never written into the snapshot.
 *
 * @throws MapSnapshotPublishError when a layer is colored by a column that is
 * never public, or when a column its popup leaves out sets both its symbol
 * sizes and its color, SensitivityViolationError when a layer would publish
 * geometry its policy forbids, or any error that kept a layer from drawing.
 * Nothing is published partially.
 */
export async function compileMapSnapshot(
  options: CompileMapSnapshotOptions,
): Promise<MapSnapshot> {
  const compiledLayers = await _compileVisibleLayers(options);
  const legendUpdates = new Map(
    compiledLayers.flatMap((compiled) => {
      return compiled.legendUpdate
        ? [[compiled.snapshotLayer.layerId, compiled.legendUpdate] as const]
        : [];
    }),
  );
  const configWithLegends = PersistedLayerLegends.withLegendUpdates({
    mapConfig: options.mapConfig,
    legendUpdates,
  });
  return {
    version: 1,
    mapId: options.mapId,
    mapName: options.mapName,
    config: createPublicMapConfigFromMapConfig({
      config: configWithLegends,
      publishedLayerIds: new Set(
        compiledLayers.map((compiled) => {
          return compiled.snapshotLayer.layerId;
        }),
      ),
    }),
    layers: compiledLayers.map(prop("snapshotLayer")),
  };
}
