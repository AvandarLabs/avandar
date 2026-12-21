import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getCategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalLayerColumns/getCategoricalLayerColumns";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { Workspace } from "$/models/Workspace/Workspace";

function _makeColumn(
  name: string,
  dataType: AvaDataType.T = "varchar",
  originalDataType?: string,
): QueryColumn.T {
  const now = new Date().toISOString();
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: originalDataType ?? dataType.toUpperCase(),
    dataType,
    detectedDataType: originalDataType ?? dataType.toUpperCase(),
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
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
    slug: name,
    description: undefined,
    dataType: "varchar",
    isArray: true,
    bucketGrain: undefined,
    isPrimaryKey: false,
    isRequired: false,
  });
  return QueryColumn.makeFromConceptAttributes([baseColumn])[0]!;
}

describe("getCategoricalLayerColumns", () => {
  it("orders text columns before other eligible columns and deduplicates by baseColumn.id", () => {
    const lat = _makeColumn("latitude", "double");
    const lng = _makeColumn("longitude", "double");
    const tier = _makeColumn("tier", "bigint");
    const active = _makeColumn("active", "boolean");
    const facilityType = _makeColumn("facility_type", "varchar");
    const duplicateFacilityType = QueryColumn.makeFromDatasetColumn(
      facilityType.baseColumn,
    );
    const createdAt = _makeColumn("created_at", "timestamp");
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

    expect(result.textColumns.map((col) => col.id)).toEqual([facilityType.id]);
    expect(result.otherColumns.map((col) => col.id)).toEqual([
      tier.id,
      active.id,
    ]);
    expect(result.allColumns.map((col) => col.id)).toEqual([
      facilityType.id,
      tier.id,
      active.id,
    ]);
  });

  it("excludes bound geometryColumn from eligible columns", () => {
    const geom = _makeColumn("geom", "varchar");
    const district = _makeColumn("district", "varchar");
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

    expect(result.allColumns.map((col) => col.id)).toEqual([district.id]);
  });

  it("returns empty lists for area-aggregation and buffer bindings", () => {
    const district = _makeColumn("district", "varchar");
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
});
