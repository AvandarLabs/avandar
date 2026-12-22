import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getCategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalLayerColumns/getCategoricalLayerColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { Workspace } from "$/models/Workspace/Workspace";

function _makeDatasetColumn(
  options: Readonly<{ name: string; dataType?: AvaDataType.T }>,
): DatasetColumn.T {
  const { name, dataType = "varchar" } = options;
  const now = new Date().toISOString();
  const duckDbType = AvaDataType.toDuckDbTypeSql(dataType);
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: duckDbType,
    dataType,
    detectedDataType: duckDbType,
    description: undefined,
    columnIdx: 0,
  });
}

function _makeColumn(
  options: Readonly<{ name: string; dataType?: AvaDataType.T }>,
): QueryColumn.T {
  return QueryColumn.makeFromDatasetColumn(_makeDatasetColumn(options));
}

function _makeListColumn(name: string): QueryColumn.T {
  const now = new Date().toISOString();
  const baseColumn = Model.make("ConceptAttribute", {
    id: uuid<ConceptAttribute.Id>(),
    conceptId: uuid<Concept.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    description: undefined,
    dataType: "varchar",
    isArray: true,
    bucketGrain: undefined,
    mappingType: "dataset_column",
    isLabel: false,
    isIdentifier: false,
    allowManualEdit: false,
  });
  return QueryColumn.makeFromConceptAttributes([baseColumn])[0]!;
}

describe("getCategoricalLayerColumns", () => {
  it("orders text columns before other eligible columns and deduplicates by baseColumn.id", () => {
    const lat = _makeColumn({ name: "latitude", dataType: "double" });
    const lng = _makeColumn({ name: "longitude", dataType: "double" });
    const tier = _makeColumn({ name: "tier", dataType: "bigint" });
    const active = _makeColumn({ name: "active", dataType: "boolean" });
    const facilityTypeBase = _makeDatasetColumn({ name: "facility_type" });
    const facilityType = QueryColumn.makeFromDatasetColumn(facilityTypeBase);
    const duplicateFacilityType =
      QueryColumn.makeFromDatasetColumn(facilityTypeBase);
    const createdAt = _makeColumn({
      name: "created_at",
      dataType: "timestamp",
    });
    const tags = _makeListColumn("tags");

    const baseLayer = MapLayer.makeEmpty("Facilities");
    const layer: MapLayer.T = {
      ...baseLayer,
      geoBinding: {
        type: "latLngColumns",
        latitude: lat.id,
        longitude: lng.id,
      },
      source: {
        ...baseLayer.source,
        queryColumns: [lat, lng, facilityType],
        sourceColumns: [
          lat,
          lng,
          tier,
          active,
          duplicateFacilityType,
          createdAt,
          tags,
        ],
      },
    };

    const result = getCategoricalLayerColumns(layer);

    expect(
      result.textColumns.map((col) => {
        return col.id;
      }),
    ).toEqual([facilityType.id]);
    expect(
      result.otherColumns.map((col) => {
        return col.id;
      }),
    ).toEqual([tier.id, active.id]);
    expect(
      result.allColumns.map((col) => {
        return col.id;
      }),
    ).toEqual([facilityType.id, tier.id, active.id]);
  });

  it("excludes bound geometryColumn from eligible columns", () => {
    const geom = _makeColumn({ name: "geom" });
    const district = _makeColumn({ name: "district" });
    const baseLayer = MapLayer.createArea("Districts");
    const layer: MapLayer.T = {
      ...baseLayer,
      geoBinding: {
        type: "geometryColumn",
        column: geom.id,
        encoding: "geojson",
        family: "polygon",
        simplification: undefined,
        sourceCrs: undefined,
      },
      source: {
        ...baseLayer.source,
        queryColumns: [geom, district],
      },
    };

    const result = getCategoricalLayerColumns(layer);

    expect(
      result.allColumns.map((col) => {
        return col.id;
      }),
    ).toEqual([district.id]);
  });

  it("returns empty lists for area-aggregation and buffer bindings", () => {
    const district = _makeColumn({ name: "district" });
    const baseLayer = MapLayer.createArea("Bins");
    const gridLayer: MapLayer.T = {
      ...baseLayer,
      geoBinding: {
        type: "binPointsToGrid",
        grid: "hex",
        sizeMeters: 10_000,
        points: {
          type: "latLngColumns",
          latitude: uuid<QueryColumn.Id>(),
          longitude: uuid<QueryColumn.Id>(),
        },
        aggregation: {
          operation: "count",
          outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
        },
      },
      source: {
        ...baseLayer.source,
        queryColumns: [district],
      },
    };
    const bufferLayer: MapLayer.T = {
      ...baseLayer,
      geoBinding: {
        type: "bufferOfLayer",
        layerId: uuid<MapLayer.Id>(),
        distanceMeters: 1000,
        distanceUnit: "m",
        labelColumn: undefined,
        dissolve: false,
      },
      source: {
        ...baseLayer.source,
        queryColumns: [district],
      },
    };

    expect(getCategoricalLayerColumns(gridLayer).allColumns).toEqual([]);
    expect(getCategoricalLayerColumns(bufferLayer).allColumns).toEqual([]);
  });

  it("excludes bound lat/lng and geometry columns even when queryColumns and sourceColumns hold distinct QueryColumn.Ids for the same baseColumn.id", () => {
    const latBase = _makeDatasetColumn({
      name: "latitude",
      dataType: "double",
    });
    const lngBase = _makeDatasetColumn({
      name: "longitude",
      dataType: "double",
    });
    const geomBase = _makeDatasetColumn({ name: "geom", dataType: "varchar" });
    const latQuery = QueryColumn.makeFromDatasetColumn(latBase);
    const latSource = QueryColumn.makeFromDatasetColumn(latBase);
    const lngQuery = QueryColumn.makeFromDatasetColumn(lngBase);
    const lngSource = QueryColumn.makeFromDatasetColumn(lngBase);
    const geomQuery = QueryColumn.makeFromDatasetColumn(geomBase);
    const geomSource = QueryColumn.makeFromDatasetColumn(geomBase);
    const category = _makeColumn({ name: "facility_type" });

    const latLngBase = MapLayer.makeEmpty("Points");
    const latLngLayer: MapLayer.T = {
      ...latLngBase,
      geoBinding: {
        type: "latLngColumns",
        latitude: latQuery.id,
        longitude: lngQuery.id,
      },
      source: {
        ...latLngBase.source,
        queryColumns: [latQuery, lngQuery],
        sourceColumns: [latSource, lngSource, category],
      },
    };
    expect(
      getCategoricalLayerColumns(latLngLayer).allColumns.map((c) => {
        return c.id;
      }),
    ).toEqual([category.id]);

    const geomLayerBase = MapLayer.createArea("Areas");
    const geomLayer: MapLayer.T = {
      ...geomLayerBase,
      geoBinding: {
        type: "geometryColumn",
        column: geomQuery.id,
        encoding: "wkt",
        family: "polygon",
        simplification: undefined,
        sourceCrs: undefined,
      },
      source: {
        ...geomLayerBase.source,
        queryColumns: [geomQuery],
        sourceColumns: [geomSource, category],
      },
    };
    expect(
      getCategoricalLayerColumns(geomLayer).allColumns.map((c) => {
        return c.id;
      }),
    ).toEqual([category.id]);
  });

  it("excludes place_id when isPlacesLayer is true", () => {
    const placeId = _makeColumn({ name: "place_id" });
    const category = _makeColumn({ name: "category" });
    const base = MapLayer.makeEmpty("Places");
    const layer: MapLayer.T = {
      ...base,
      source: { ...base.source, queryColumns: [placeId, category] },
    };

    expect(
      getCategoricalLayerColumns(layer, { isPlacesLayer: true }).allColumns.map(
        (c) => {
          return c.id;
        },
      ),
    ).toEqual([category.id]);
    const nonPlacesColumns = getCategoricalLayerColumns(layer, {
      isPlacesLayer: false,
    }).allColumns;
    expect(
      nonPlacesColumns.map((c) => {
        return c.id;
      }),
    ).toEqual([placeId.id, category.id]);
  });

  it("excludes place_id on a places layer however it is aliased, and offers the same columns on an ordinary dataset", () => {
    const placeIdBase = _makeDatasetColumn({ name: "place_id" });
    const aliasedPlaceId: QueryColumn.T = {
      ...QueryColumn.makeFromDatasetColumn(placeIdBase),
      outputAlias: "identifier",
    };
    const unaliasedPlaceId = QueryColumn.makeFromDatasetColumn(placeIdBase);
    const renamedPlaceId = QueryColumn.makeFromDatasetColumn({
      ...placeIdBase,
      name: "site_key",
    });
    const category = _makeColumn({ name: "category" });
    const base = MapLayer.makeEmpty("Places");
    const getOfferedIds = (
      options: Readonly<{
        placeIdColumn: QueryColumn.T;
        isPlacesLayer: boolean;
      }>,
    ): QueryColumn.Id[] => {
      return getCategoricalLayerColumns(
        {
          ...base,
          source: {
            ...base.source,
            queryColumns: [options.placeIdColumn, category],
            sourceColumns: [unaliasedPlaceId],
          },
        },
        { isPlacesLayer: options.isPlacesLayer },
      ).allColumns.map((column) => {
        return column.id;
      });
    };

    [aliasedPlaceId, renamedPlaceId].forEach((placeIdColumn) => {
      expect(getOfferedIds({ placeIdColumn, isPlacesLayer: true })).toEqual([
        category.id,
      ]);
      expect(getOfferedIds({ placeIdColumn, isPlacesLayer: false })).toEqual([
        placeIdColumn.id,
        category.id,
      ]);
    });
  });
});
