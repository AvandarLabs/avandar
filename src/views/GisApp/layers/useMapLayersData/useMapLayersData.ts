import { hashKey, useQueries } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { MapLayerData } from "@/views/GisApp/layers/MapLayerData/MapLayerData";
import { useDuckDbSpatialAvailability } from "@/views/GisApp/useDuckDbSpatialAvailability";
import { createLayerQuery, layerNeedsSpatial } from "./layerQueryOptions";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LayerQueryContext } from "./layerQueryOptions";
import type { DuckDbSpatialAvailability } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import type { MapOverlay } from "@/clients/maps/MapLayerSpatialQuery/compileMapLayerSpatialQuery/compileMapLayerSpatialQuery.types";
import type { VirtualDatasetSnapshot } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { MapLayerDataResult } from "@/views/GisApp/layers/MapLayerDataResult.types";
import type { RefObject } from "react";

type LayerQueryResult = {
  data: MapLayerDataResult | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  refetch: () => unknown;
};

type UseMapLayersDataOptions = {
  virtualDatasetSnapshot?: Readonly<VirtualDatasetSnapshot>;
  onGrantDenied?: (grantId: string) => void;
  layers: readonly MapLayer.T[];
  workspaceId: Workspace.Id;
  zoom?: number;
  simplificationReferenceLatitude?: number;
  datasets?: readonly Dataset.T[];
  datasetColumns?: readonly DatasetColumn.T[];
  overlay: MapOverlay;

  /** The map's secret key for jittered points. Never published. */
  jitterSalt: string;
};

/** One layer's query, as the map render pipeline needs to see it. */
export type MapLayerQueryState = {
  data: MapLayerDataResult | undefined;
  isLoading: boolean;
  isRefreshing: boolean;
  error: Error | undefined;
  refetch: () => void;
};

/** True while a configured spatial layer waits on the Spatial request. */
function _isWaitingForSpatial({
  layer,
  overlay,
  availability,
}: {
  layer: MapLayer.T;
  overlay: MapOverlay;
  availability: DuckDbSpatialAvailability;
}): boolean {
  return layerNeedsSpatial({ layer, overlay }) && availability === "loading";
}

/** Returns a local capability error before any QETL request is attempted. */
function _getCapabilityError({
  layer,
  overlay,
  availability,
}: {
  layer: MapLayer.T;
  overlay: MapOverlay;
  availability: DuckDbSpatialAvailability;
}): Error | undefined {
  return layerNeedsSpatial({ layer, overlay }) && availability === "unavailable"
    ? new Error("DuckDB Spatial is unavailable for this geometry layer")
    : undefined;
}

/** A layer's last data and the view-free key hash it was queried under. */
type LastLayerData = {
  data: MapLayerDataResult;
  viewFreeKeyHash: string;
};

type ViewFreeKeyContext = Pick<
  LayerQueryContext,
  "workspaceId" | "overlay" | "layers" | "virtualDatasetSnapshot"
>;

/**
 * Hashes a layer's query key without its view contexts, so the hash ignores
 * the zoom band and the simplification latitude but changes with anything
 * else the key holds: the source and its filters, the geo binding, the
 * sensitivity, the time range, the AOI, and the layers it depends on.
 *
 * It also ignores Spatial availability, which sits inside `spatialContext`.
 * That is safe only because the `isEnabled` guard on the placeholder drops a
 * layer's last data once availability changes to "unavailable".
 */
function _makeViewFreeKeyHashFromLayer({
  layer,
  context,
}: {
  layer: MapLayer.T;
  context: ViewFreeKeyContext;
}): string {
  return hashKey([
    context.workspaceId,
    ...MapLayerData.getQueryKeyFromMapLayer(
      layer,
      undefined,
      context.overlay,
      context.layers,
      undefined,
    ),
    ...(context.virtualDatasetSnapshot
      ? [context.virtualDatasetSnapshot.grantId]
      : []),
  ]);
}

/** A layer paired with its view-free key hash for one render. */
type HashedLayer = {
  layer: MapLayer.T;
  viewFreeKeyHash: string;
};

/**
 * Pairs each layer in the context's stack with its view-free key hash.
 *
 * `useMapLayersData` builds this once per render, so `_createLayerQuery` and
 * `_makeLastDataByLayerIdFromResults` see the same hash for each layer.
 */
function _makeHashedLayersFromContext(
  context: ViewFreeKeyContext,
): HashedLayer[] {
  return context.layers.map((layer) => {
    return {
      layer,
      viewFreeKeyHash: _makeViewFreeKeyHashFromLayer({ layer, context }),
    };
  });
}

/** Each layer's current data and key hash, for layers that have any data. */
function _makeLastDataByLayerIdFromResults({
  hashedLayers,
  results,
}: {
  hashedLayers: readonly HashedLayer[];
  results: readonly LayerQueryResult[];
}): Map<MapLayer.Id, LastLayerData> {
  const lastDataByLayerId = new Map<MapLayer.Id, LastLayerData>();
  hashedLayers.forEach(({ layer, viewFreeKeyHash }, layerIndex) => {
    const data = results[layerIndex]?.data;
    if (data !== undefined) {
      lastDataByLayerId.set(layer.id, { data, viewFreeKeyHash });
    }
  });
  return lastDataByLayerId;
}

/**
 * Reads a layer's last data from the ref, only under a matching key hash.
 *
 * TanStack calls `placeholderData` inside `getOptimisticResult`, which runs
 * during render, so this getter reads the ref during render. That is safe:
 * the ref only ever holds data from a committed render, and it is written in
 * an effect, never during render.
 */
function _makeLastDataGetterFromRef(
  lastDataByLayerIdRef: RefObject<ReadonlyMap<MapLayer.Id, LastLayerData>>,
): LayerQueryContext["getLastData"] {
  return (layerId, viewFreeKeyHash) => {
    const lastLayerData = lastDataByLayerIdRef.current.get(layerId);
    return lastLayerData?.viewFreeKeyHash === viewFreeKeyHash
      ? lastLayerData.data
      : undefined;
  };
}

function _toLayerQueryStateMap({
  layers,
  overlay,
  spatialAvailability,
  results,
}: {
  layers: readonly MapLayer.T[];
  overlay: MapOverlay;
  spatialAvailability: DuckDbSpatialAvailability;
  results: readonly LayerQueryResult[];
}): Map<MapLayer.Id, MapLayerQueryState> {
  return new Map(
    layers.map((layer, layerIndex) => {
      const result = results[layerIndex];
      return [
        layer.id,
        {
          data: result?.data,
          isLoading:
            _isWaitingForSpatial({
              layer,
              overlay,
              availability: spatialAvailability,
            }) ||
            (result?.isLoading ?? false),
          isRefreshing:
            result?.data !== undefined && (result?.isFetching ?? false),
          error:
            _getCapabilityError({
              layer,
              overlay,
              availability: spatialAvailability,
            }) ??
            result?.error ??
            undefined,
          refetch: () => {
            void result?.refetch();
          },
        },
      ];
    }),
  );
}

type LastLayerState = Parameters<
  typeof _makeLastDataByLayerIdFromResults
>[0] & {
  lastDataByLayerIdRef: { current: ReadonlyMap<MapLayer.Id, LastLayerData> };
};

function useRememberLastLayerData({
  hashedLayers,
  results,
  lastDataByLayerIdRef,
}: Readonly<LastLayerState>): void {
  // Runs after every commit: the `useQueries` result is a new array on each
  // render, so it cannot serve as a dependency.
  useEffect(function rememberLastLayerData() {
    lastDataByLayerIdRef.current = _makeLastDataByLayerIdFromResults({
      hashedLayers,
      results,
    });
  });
}

/**
 * Runs the independent structured query for every configured map layer.
 *
 * Reads the Spatial capability but assumes the extension is already
 * available.
 */
export function useMapLayersData({
  layers,
  virtualDatasetSnapshot,
  onGrantDenied,
  workspaceId,
  zoom = 0,
  simplificationReferenceLatitude = 0,
  datasets = [],
  datasetColumns = [],
  overlay,
  jitterSalt,
}: UseMapLayersDataOptions): Map<MapLayer.Id, MapLayerQueryState> {
  const spatialAvailability = useDuckDbSpatialAvailability();
  const lastDataByLayerIdRef = useRef<ReadonlyMap<MapLayer.Id, LastLayerData>>(
    new Map(),
  );
  const context = {
    layers,
    virtualDatasetSnapshot,
    onGrantDenied,
    workspaceId,
    zoomBand: Math.max(0, Math.min(24, Math.floor(zoom))),
    simplificationReferenceLatitude,
    datasets,
    datasetColumns,
    overlay,
    spatialAvailability,
    jitterSalt,
    // Reads the ref during render: see `_makeLastDataGetterFromRef`.
    getLastData: _makeLastDataGetterFromRef(lastDataByLayerIdRef),
  };
  const hashedLayers = _makeHashedLayersFromContext(context);
  const results = useQueries({
    queries: hashedLayers.map(({ layer, viewFreeKeyHash }) => {
      return createLayerQuery({ layer, context, viewFreeKeyHash });
    }),
  });
  useRememberLastLayerData({ hashedLayers, results, lastDataByLayerIdRef });
  return _toLayerQueryStateMap({
    layers,
    overlay,
    spatialAvailability,
    results,
  });
}
