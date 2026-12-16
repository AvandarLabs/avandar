import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { createSpatialLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { MapLayerQueryState } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData";
import type { Mock } from "vitest";

/** Mock query responses configured for point-layer tests. */
export type MockPointLayerQueryOptions = Readonly<{
  runSpatialQueryMock: Mock;
  mappableRowCount: number;
  sourceRowCount?: number;
  dropNullCoordinateCount?: number;
  cellCount?: number;
  dataRows?: UnknownRow[];
}>;

function _makeQueryResult(data: UnknownRow[]): QueryResult.T<UnknownRow> {
  return {
    id: uuid<QueryResult.Id>(),
    columns: [],
    data,
    numRows: data.length,
  };
}

/**
 * Answers the statements a lat/lng point layer issues through the workspace
 * session: the coordinate audit first, then either the layer's source query or,
 * above the aggregation threshold, a cell count and the aggregate itself.
 *
 * Dispatching on the result column each statement is defined by, rather than on
 * call order, keeps these tests honest if the loader's steps are reordered.
 */
export function mockPointLayerQueries(options: MockPointLayerQueryOptions): {
  getDataSql: () => string[];
} {
  const dataSql: string[] = [];
  options.runSpatialQueryMock.mockImplementation(
    async ({ rawSql }: { rawSql: string }) => {
      if (rawSql.includes("source_row_count")) {
        return _makeQueryResult([
          {
            source_row_count:
              options.sourceRowCount ?? options.mappableRowCount,
            mappable_row_count: options.mappableRowCount,
            drop_null_coordinate: options.dropNullCoordinateCount ?? 0,
            drop_non_numeric_coordinate: 0,
            drop_out_of_range: 0,
            drop_suspected_lat_lng_swap: 0,
            drop_null_island: 0,
          },
        ]);
      }
      if (rawSql.includes("point_aggregate_cell_count")) {
        return _makeQueryResult([
          { point_aggregate_cell_count: options.cellCount ?? 1 },
        ]);
      }
      dataSql.push(rawSql);
      return _makeQueryResult(options.dataRows ?? [{ cases: 1 }]);
    },
  );
  return {
    getDataSql: () => {
      return dataSql;
    },
  };
}

/** A WKT polygon layer whose geometry column is in its own query. */
export function createPolygonFilterLayer(): MapLayer.T {
  const base = createSpatialLayer();
  const binding = base.geoBinding;
  if (binding?.type !== "geometryColumn") {
    throw new Error("The spatial fixture binds a geometry column");
  }
  return { ...base, geoBinding: { ...binding, family: "polygon" } };
}

/** A spatial query's one-row envelope holding `features`. */
export function createSpatialEnvelopeResult(
  features: GeoJSON.Feature[],
): QueryResult.T<UnknownRow> {
  return {
    id: uuid<QueryResult.Id>(),
    columns: [],
    numRows: 1,
    data: [
      {
        __avandar_feature_collection: { type: "FeatureCollection", features },
        __avandar_diagnostics: {
          sourceCount: features.length,
          parsedCount: features.length,
          invalidCount: 0,
          observedFamilies: features.length > 0 ? ["point"] : [],
          hasMixedFamilies: false,
        },
      },
    ],
  };
}

/**
 * A hydrated WKT point layer whose popup shows all fields, as a map's
 * schools layer is: only the geometry column is selected, and a name column
 * waits in its source columns for the query-time widening to add.
 */
export function createPopupAllPointLayer(): MapLayer.T {
  const layer = createSpatialLayer();
  const nameColumn = QueryColumn.makeFromDatasetColumn({
    ...layer.source.queryColumns[0]!.baseColumn,
    id: uuid(),
    name: "loc_name",
  } as Parameters<typeof QueryColumn.makeFromDatasetColumn>[0]);
  return {
    ...layer,
    source: {
      ...layer.source,
      sourceColumns: [layer.source.queryColumns[0]!, nameColumn],
    },
  };
}

/** A query that never settles, so the layer stays mid-load. */
export function neverSettles(): Promise<never> {
  return new Promise(() => {
    return undefined;
  });
}

/** A layer's drawn spatial features, or undefined when it has none. */
export function getSpatialFeatures(
  layerState: MapLayerQueryState | undefined,
): GeoJSON.Feature[] | undefined {
  return layerState?.data?.type === "spatial"
    ? layerState.data.featureCollection.features
    : undefined;
}
