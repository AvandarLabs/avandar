import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";
import { getMapDatasetReads } from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";

function _getReads(
  layers: readonly MapLayer.T[],
  metadata: Partial<Parameters<typeof getMapDatasetReads>[0]> = {},
): ReturnType<typeof getMapDatasetReads> {
  return getMapDatasetReads({
    config: { ...AvaMapConfig.makeEmpty(), layers: [...layers] },
    conceptAttributes: [],
    datasetColumnMappings: [],
    ...metadata,
  });
}

describe("getMapDatasetReads", () => {
  it("lists each dataset column once across its layers", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    const second = {
      ...layer,
      id: uuid<MapLayer.Id>(),
      source: {
        ...layer.source,
        queryColumns: datasetColumns.map(QueryColumn.makeFromDatasetColumn),
      },
    };
    expect(_getReads([layer, second])).toEqual([
      { datasetId: dataset.id, columnNames: ["lat", "lon", "notes"] },
    ]);
  });

  it("counts every source field in an exact layer with an all-fields popup", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    expect(_getReads([{
      ...layer,
      source: {
        ...layer.source,
        sourceColumns: datasetColumns.map(QueryColumn.makeFromDatasetColumn),
      },
    }])).toEqual([
      { datasetId: dataset.id, columnNames: ["lat", "lon", "notes"] },
    ]);
  });

  it("keeps a selected-fields popup limited to queried columns", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    expect(_getReads([{
      ...layer,
      popup: {
        columnIds: [layer.source.queryColumns[0]!.id],
        action: undefined,
      },
      source: {
        ...layer.source,
        sourceColumns: datasetColumns.map(QueryColumn.makeFromDatasetColumn),
      },
    }])).toEqual([{ datasetId: dataset.id, columnNames: ["lat", "lon"] }]);
  });

  it("keeps a displaced layer limited to queried columns", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    expect(_getReads([MapLayer.withSensitivity({
      ...layer,
      source: {
        ...layer.source,
        sourceColumns: datasetColumns.map(QueryColumn.makeFromDatasetColumn),
      },
    }, { mode: "jitter", radiusMeters: 100 })])).toEqual([
      { datasetId: dataset.id, columnNames: ["lat", "lon"] },
    ]);
  });

  it("counts fields used as labels by a buffer layer", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    const columns = datasetColumns.map(QueryColumn.makeFromDatasetColumn);
    const source = {
      ...layer,
      popup: { columnIds: [], action: undefined },
      source: { ...layer.source, sourceColumns: columns },
    };
    const buffer: MapLayer.T = {
      ...MapLayer.makeEmpty("Rings"),
      geoBinding: {
        type: "bufferOfLayer",
        layerId: source.id,
        distanceMeters: 1000,
        distanceUnit: "km",
        labelColumn: columns[2]!.id,
        dissolve: false,
      },
    };
    expect(_getReads([source, buffer])).toEqual([
      { datasetId: dataset.id, columnNames: ["lat", "lon", "notes"] },
    ]);
  });

  it("counts all mapped datasets of a case type with unknown columns", () => {
    const fixture = createMapPublicationFixture();
    const concept = createConceptPublicationFixture(fixture);
    const secondDatasetId = uuid<Dataset.Id>();
    expect(_getReads([concept.layer], {
      conceptAttributes: concept.conceptAttributes,
      datasetColumnMappings: [
        ...concept.datasetColumnMappings,
        { ...concept.datasetColumnMappings[0]!, datasetId: secondDatasetId },
        {
          ...concept.datasetColumnMappings[0]!,
          conceptAttributeId: uuid<ConceptAttribute.Id>(),
          datasetId: uuid<Dataset.Id>(),
        },
      ],
    })).toEqual([
      { datasetId: fixture.dataset.id, columnNames: "unknown" },
      { datasetId: secondDatasetId, columnNames: "unknown" },
    ]);
  });

  it.each([true, false])("keeps unknown reads with mixed sources, concept first: %s", (conceptFirst) => {
    const fixture = createMapPublicationFixture();
    const concept = createConceptPublicationFixture(fixture);
    const layers = conceptFirst
      ? [concept.layer, fixture.layer]
      : [fixture.layer, concept.layer];
    expect(_getReads(layers, concept)).toEqual([
      { datasetId: fixture.dataset.id, columnNames: "unknown" },
    ]);
  });

  it("counts hidden layers that can supply spatial filters", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(_getReads([{ ...layer, isVisible: false }])).toEqual([
      { datasetId: dataset.id, columnNames: ["lat", "lon"] },
    ]);
  });

  it("uses unknown columns for a nested query", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(_getReads([{
      ...layer,
      source: {
        ...layer.source,
        nestedSubquery: {
          type: "subquery", id: "inner", sql: "SELECT 1", alias: "t",
        },
      },
    }])).toEqual([{ datasetId: dataset.id, columnNames: "unknown" }]);
  });

  it("uses unknown columns for a joined query", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(_getReads([{
      ...layer,
      source: {
        ...layer.source,
        joins: [{
          id: "join",
          kind: "cross",
          target: { type: "table", tableName: dataset.id },
          on: [],
        }],
      },
    }])).toEqual([{ datasetId: dataset.id, columnNames: "unknown" }]);
  });

  it.each(["joinToBoundaries", "aggregatePointsToBoundaries"] as const)(
    "counts boundary datasets for %s without column names", (bindingType) => {
    const boundaryDatasetId = uuid<Dataset.Id>();
    const area: MapLayer.T = {
      ...MapLayer.createArea("ZIP codes"),
      geoBinding: {
        ...(bindingType === "joinToBoundaries" ? {
          type: bindingType,
          dataKeyColumn: uuid<QueryColumn.Id>(),
          matching: "exact" as const,
        } : {
          type: bindingType,
          points: {
            type: "latLngColumns" as const,
            latitude: uuid<QueryColumn.Id>(),
            longitude: uuid<QueryColumn.Id>(),
          },
        }),
        boundary: {
          datasetId: boundaryDatasetId,
          geometryColumnId: uuid<DatasetColumn.Id>(),
          geometryEncoding: "wkt",
          keyColumnId: uuid<DatasetColumn.Id>(),
          displayNameColumnId: undefined,
          simplification: { tolerancePixels: 1 },
        },
        aggregation: {
          operation: "count",
          outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
        },
      },
    };
    expect(_getReads([area])).toEqual([
      { datasetId: boundaryDatasetId, columnNames: "unknown" },
    ]);
  });

  it("returns no reads for a layer without a source or boundary", () => {
    expect(_getReads([MapLayer.makeEmpty("Draft")])).toEqual([]);
  });

  it("uses unknown columns when a filter ID cannot be matched", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(_getReads([{
      ...layer,
      source: {
        ...layer.source,
        filters: {
          type: "group",
          combinator: "OR",
          rules: [{
            type: "group",
            combinator: "AND",
            rules: [{ type: "rule", columnId: uuid<QueryColumn.Id>(), operator: "=", value: "Open" }],
          }],
        },
      },
    }])).toEqual([{ datasetId: dataset.id, columnNames: "unknown" }]);
  });

  it("uses unknown columns when a filter ID matches several source columns", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    const column = QueryColumn.makeFromDatasetColumn(datasetColumns[2]!);
    expect(_getReads([{
      ...layer,
      popup: { columnIds: [], action: undefined },
      source: {
        ...layer.source,
        sourceColumns: [column, { ...column, sourceColumnName: "availability" }],
        filters: {
          type: "group",
          combinator: "AND",
          rules: [{ type: "rule", columnId: column.id, operator: "=", value: "Open" }],
        },
      },
    }])).toEqual([{ datasetId: dataset.id, columnNames: "unknown" }]);
  });

  it("uses the SQL source name for a projected column", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(_getReads([{
      ...layer,
      source: {
        ...layer.source,
        queryColumns: layer.source.queryColumns.map((column) => {
          return column.baseColumn.name === "lat"
            ? { ...column, sourceColumnName: "latitude" }
            : column;
        }),
      },
    }])).toEqual([{ datasetId: dataset.id, columnNames: ["latitude", "lon"] }]);
  });

  it.each(["SELECT * FROM districts", "SELECT * FROM reject_errors"])(
    "stops planning when relation identities are unavailable in %s",
    (sql) => {
      const { layer } = createMapPublicationFixture();
      expect(() => {
        return _getReads([{
          ...layer,
          source: {
            ...layer.source,
            nestedSubquery: { type: "subquery", id: "inner", alias: "t", sql },
          },
        }]);
      }).toThrow("Cannot determine map query dependencies");
    },
  );

  it("resolves nested relation names through CTEs and literal table queries", () => {
    const { layer, dataset } = createMapPublicationFixture();
    const contributor = createMapPublicationFixture();
    expect(_getReads([{
      ...layer,
      source: {
        ...layer.source,
        nestedSubquery: {
          type: "subquery",
          id: "inner",
          alias: "t",
          sql: `WITH clinics AS (SELECT * FROM query_table('${contributor.dataset.id}')) SELECT * FROM clinics`,
        },
      },
    }])).toEqual([
      { datasetId: dataset.id, columnNames: "unknown" },
      { datasetId: contributor.dataset.id, columnNames: "unknown" },
    ]);
  });
});
