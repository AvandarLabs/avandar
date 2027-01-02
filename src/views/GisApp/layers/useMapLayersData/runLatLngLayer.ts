import { propEq } from "@avandar/utils";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { CategoryValueProperty } from "@/clients/maps/MapLayerSpatialQuery/CategoryValueProperty";
import { compileLatLngLayerSourceSql } from "@/clients/maps/MapLayerSpatialQuery/compileLatLngLayerSourceSql/compileLatLngLayerSourceSql";
import { compileSpatialFilterEnvelopeSql } from "@/clients/maps/MapLayerSpatialQuery/compileSpatialFilteredQuery/compileSpatialFilteredQuery";
import { runPointLayerQuery } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/runPointLayerQuery";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { runStructuredQueryWithMetadata } from "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata";
import { getPaintValueColumnName } from "@/views/GisApp/layers/useAvaMapRender/getPaintValueColumnName";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  MapOverlay,
  SpatialFilterCompileOptions,
} from "@/clients/maps/MapLayerSpatialQuery/compileMapLayerSpatialQuery/compileMapLayerSpatialQuery.types";
import type { PointAggregateCategoryColumn } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/compilePointAggregateSql";
import type { PointLayerSource } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/runPointLayerQuery";
import type { QueryRelationAssertion } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { VirtualDatasetSnapshot } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { MapLayerDataResult } from "@/views/GisApp/layers/MapLayerDataResult.types";

type RunLatLngLayerOptions = {
  layer: MapLayer.T;
  workspaceId: Workspace.Id;
  overlay: MapOverlay;
  zoomBand: number;
  simplificationReferenceLatitude: number;
  stack: readonly MapLayer.T[];
  resolveMetadata: SpatialFilterCompileOptions["resolveMetadata"];
  signal?: AbortSignal;
  rebuildVirtualDatasets?: boolean;
  virtualDatasetSnapshot?: Readonly<VirtualDatasetSnapshot>;
  assertQueryRelations?: QueryRelationAssertion;
};

/** The layer's filtered rows, or undefined when its columns are incomplete. */
function _getLatLngLayerSource(
  options: RunLatLngLayerOptions,
): ReturnType<typeof compileLatLngLayerSourceSql> {
  return compileLatLngLayerSourceSql({
    layer: options.layer,
    overlay: options.overlay,
    spatialFilterEnvelopeSql: compileSpatialFilterEnvelopeSql(options),
  });
}

function _getCategoryColumn(
  layer: MapLayer.T,
): PointAggregateCategoryColumn | undefined {
  const propertyName = CategoryValueProperty.getNameFromLayer(layer);
  const colorColumnId = MapLayer.getClassifiedColorColumnId(layer);
  if (!propertyName || !colorColumnId) {
    return undefined;
  }
  const column = layer.source.queryColumns.find(propEq("id", colorColumnId));
  if (!column) {
    return undefined;
  }
  return {
    columnName: QueryColumn.getDerivedColumnName(column),
    propertyName,
    isText: AvaDataType.isText(column.baseColumn.dataType),
    isBigInt: column.baseColumn.dataType === "bigint",
  };
}

/**
 * The filtered SQL and column names a lat/lng layer aggregates over, plus the
 * name of the category text that SQL computed for each row, if any.
 */
function _getLatLngPointSource(
  options: RunLatLngLayerOptions,
):
  | (PointLayerSource & { rowCategoryValueName: string | undefined })
  | undefined {
  const layerSource = _getLatLngLayerSource(options);
  if (!layerSource) {
    return undefined;
  }
  return {
    rowCategoryValueName: layerSource.categoryValueName,
    sourceSql: layerSource.sql,
    latitudeColumnName: layerSource.latitudeColumnName,
    longitudeColumnName: layerSource.longitudeColumnName,
    valueColumnName: getPaintValueColumnName(options.layer),
    categoryColumn: _getCategoryColumn(options.layer),
  };
}

function _assertStructuredQueryAllowed(options: RunLatLngLayerOptions): void {
  if (options.virtualDatasetSnapshot) {
    throw new Error("Map queries with verified sources require compiled SQL.");
  }
  if (options.assertQueryRelations) {
    throw new Error(
      "Map queries with concept validation require compiled SQL.",
    );
  }
}

/**
 * Loads a lat/lng point layer's rows for `useMapLayersData`, letting DuckDB
 * aggregate the points when the row count would cost the browser more heap
 * than it has. A layer that cannot compile its own source SQL falls back to
 * structured-query execution, which is also where the Data Explorer's
 * large-dataset guard lives.
 */
export async function runLatLngLayer(
  options: RunLatLngLayerOptions,
): Promise<MapLayerDataResult> {
  const pointSource = _getLatLngPointSource(options);
  if (pointSource) {
    const { queryResult, audit, aggregation } = await runPointLayerQuery({
      ...pointSource,
      zoomBand: options.zoomBand,
      runQuery: async (rawSql) => {
        return await WorkspaceQuerySession.runQuery({
          rawSql,
          workspaceId: options.workspaceId,
          signal: options.signal,
          rebuildVirtualDatasets: options.rebuildVirtualDatasets,
          virtualDatasetSnapshot: options.virtualDatasetSnapshot,
          ...(options.assertQueryRelations
            ? { assertQueryRelations: options.assertQueryRelations }
            : {}),
        });
      },
    });
    return {
      type: "rows",
      queryResult,
      didAutoLimit: false,
      audit,
      aggregation,
      categoryValueName: aggregation
        ? pointSource.categoryColumn?.propertyName
        : pointSource.rowCategoryValueName,
    };
  }
  _assertStructuredQueryAllowed(options);
  const { result, didAutoLimit } = await runStructuredQueryWithMetadata({
    auth: "workspace",
    workspaceId: options.workspaceId,
    query: options.layer.source,
    rawSql: _getLatLngLayerSource(options)?.sql,
  });
  return { type: "rows", queryResult: result, didAutoLimit };
}
