import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { ConceptRelationDeniedError } from "@/clients/qetl/QueryMediator/conceptRelation/ConceptRelationDeniedError";
import { MapLayerData } from "@/views/GisApp/layers/MapLayerData/MapLayerData";
import {
  isSpatialMapLayerBinding,
  runMapLayerQuery,
} from "./runMapLayerQuery/runMapLayerQuery";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DuckDbSpatialAvailability } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import type { MapOverlay } from "@/clients/maps/MapLayerSpatialQuery/compileMapLayerSpatialQuery/compileMapLayerSpatialQuery.types";
import type { VirtualDatasetSnapshot } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { MapLayerDataResult } from "@/views/GisApp/layers/MapLayerDataResult.types";
import type { UseQueryOptions } from "@tanstack/react-query";

/** The render inputs every layer's query reads, including its last data. */
export type LayerQueryContext = {
  virtualDatasetSnapshot?: Readonly<VirtualDatasetSnapshot>;
  onGrantDenied?: (grantId: string) => void;
  layers: readonly MapLayer.T[];
  workspaceId: Workspace.Id;
  zoomBand: number;
  simplificationReferenceLatitude: number;
  datasets: readonly Dataset.T[];
  datasetColumns: readonly DatasetColumn.T[];
  overlay: MapOverlay;
  spatialAvailability: DuckDbSpatialAvailability;
  jitterSalt: string;

  /**
   * The data a layer last resolved to, when it was queried under the same
   * view-free key hash. Undefined once anything but the view has changed.
   */
  getLastData: (
    layerId: MapLayer.Id,
    viewFreeKeyHash: string,
  ) => MapLayerDataResult | undefined;
};

/** True when the layer query uses DuckDB Spatial functions. */
export function layerNeedsSpatial({
  layer,
  overlay,
}: {
  layer: MapLayer.T;
  overlay: MapOverlay;
}): boolean {
  if (isSpatialMapLayerBinding(layer) || layer.spatialFilter !== undefined) {
    return true;
  }
  return (
    layer.geoBinding?.type === "latLngColumns" &&
    layer.applyAoiFilter &&
    overlay.aoi !== undefined
  );
}

/**
 * Builds the `placeholderData` that `createLayerQuery` gives a layer's query,
 * so a layer keeps drawing its last data while only its view changes.
 */
function _makePlaceholderDataFromContext({
  layer,
  context,
  isEnabled,
  viewFreeKeyHash,
}: {
  layer: MapLayer.T;
  context: Pick<LayerQueryContext, "getLastData">;
  isEnabled: boolean;
  viewFreeKeyHash: string;
}): UseQueryOptions<MapLayerDataResult>["placeholderData"] {
  const isLatLngPointLayer = layer.geoBinding?.type === "latLngColumns";
  // A point layer re-aggregates on every zoom band, so without a placeholder
  // the layer would blank out and refit on each step rather than repaint.
  // `useQueries` gives a layer whose key changed a new observer, so the
  // placeholder's `previous` argument is always empty and the layer's last
  // data comes from `getLastData` instead. It is offered only when the view
  // alone changed: a disabled layer, or one whose filters, sensitivity, or
  // other query inputs changed, must not keep drawing its old features.
  return isEnabled && (isSpatialMapLayerBinding(layer) || isLatLngPointLayer)
    ? () => {
        return context.getLastData(layer.id, viewFreeKeyHash);
      }
    : undefined;
}

function _buildLayerQueryKey({
  layer,
  context,
  needsSpatial,
}: {
  layer: MapLayer.T;
  context: LayerQueryContext;
  needsSpatial: boolean;
}): unknown[] {
  const isLatLngPointLayer = layer.geoBinding?.type === "latLngColumns";
  return [
    context.workspaceId,
    ...MapLayerData.getQueryKeyFromMapLayer(
      layer,
      needsSpatial
        ? {
            availability: context.spatialAvailability,
            zoomBand: context.zoomBand,
            simplificationReferenceLatitude:
              context.simplificationReferenceLatitude,
          }
        : undefined,
      context.overlay,
      context.layers,
      isLatLngPointLayer ? { zoomBand: context.zoomBand } : undefined,
    ),
    ...(context.virtualDatasetSnapshot
      ? [context.virtualDatasetSnapshot.grantId]
      : []),
  ];
}

/**
 * True when the layer can run now: it compiles, its Spatial capability is
 * ready, and its filters are hydrated.
 */
function _isLayerQueryEnabled({
  layer,
  context,
  needsSpatial,
}: {
  layer: MapLayer.T;
  context: LayerQueryContext;
  needsSpatial: boolean;
}): boolean {
  const isCapabilityReady =
    !needsSpatial || context.spatialAvailability === "available";
  return (
    MapLayerData.isQueryable(layer, context.layers) &&
    isCapabilityReady &&
    MapLayerData.hasReadySourceFilters({ layer, stack: context.layers })
  );
}

async function _runLayerQueryWithAccess({
  layer,
  context,
  signal,
}: Readonly<{
  layer: MapLayer.T;
  context: LayerQueryContext;
  signal: AbortSignal;
}>): Promise<MapLayerDataResult> {
  try {
    return await runMapLayerQuery({
      layer,
      context: {
        stack: context.layers,
        virtualDatasetSnapshot: context.virtualDatasetSnapshot,
        workspaceId: context.workspaceId,
        zoomBand: context.zoomBand,
        simplificationReferenceLatitude:
          context.simplificationReferenceLatitude,
        datasets: context.datasets,
        datasetColumns: context.datasetColumns,
        overlay: context.overlay,
        jitterSalt: context.jitterSalt,
      },
      signal,
    });
  } catch (error) {
    if (
      context.virtualDatasetSnapshot &&
      (error instanceof WorkspaceMembershipDeniedError ||
        error instanceof WorkspaceRelationsDeniedError ||
        error instanceof ConceptRelationDeniedError)
    ) {
      context.virtualDatasetSnapshot.revocation.abort(error);
      context.onGrantDenied?.(context.virtualDatasetSnapshot.grantId);
    }
    throw error;
  }
}

/** Builds one layer's query options from the render context. */
export function createLayerQuery({
  layer,
  context,
  viewFreeKeyHash,
}: {
  layer: MapLayer.T;
  context: LayerQueryContext;
  viewFreeKeyHash: string;
}): UseQueryOptions<MapLayerDataResult> {
  const needsSpatial = layerNeedsSpatial({
    layer,
    overlay: context.overlay,
  });
  const isEnabled = _isLayerQueryEnabled({ layer, context, needsSpatial });

  return {
    enabled: isEnabled,
    ...(context.virtualDatasetSnapshot
      ? { gcTime: 0, meta: { persist: false } }
      : {}),

    // `context.zoomBand` is read by `runLatLngLayer` but only enters the key
    // for a lat/lng layer, which is the only binding that reaches it: every
    // other queryable binding is spatial and carries the zoom in
    // `spatialContext` instead. Keying every layer on zoom would refetch fill
    // and line layers on every zoom step for a value they never read.
    queryKey: _buildLayerQueryKey({ layer, context, needsSpatial }),
    placeholderData: _makePlaceholderDataFromContext({
      layer,
      context,
      isEnabled,
      viewFreeKeyHash,
    }),
    queryFn: ({ signal }) => {
      return _runLayerQueryWithAccess({ layer, context, signal });
    },
  };
}
