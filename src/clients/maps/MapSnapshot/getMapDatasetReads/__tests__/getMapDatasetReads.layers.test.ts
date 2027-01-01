import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";
import { withLocatedDatasetDefaults } from "@/views/GisApp/layers/locatedDatasets/withLocatedDatasetDefaults/withLocatedDatasetDefaults";
import {
  getMapReads,
  getMapReadsWithMetadata,
} from "./getMapDatasetReadsTestHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";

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
    expect(getMapReads([layer, second])).toEqual([
      { datasetId: dataset.id, columnNames: ["lat", "lon", "notes"] },
    ]);
  });

  it("counts every source field in an exact layer with an all-fields popup", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    expect(
      getMapReads([
        {
          ...layer,
          source: {
            ...layer.source,
            sourceColumns: datasetColumns.map(
              QueryColumn.makeFromDatasetColumn,
            ),
          },
        },
      ]),
    ).toEqual([
      { datasetId: dataset.id, columnNames: ["lat", "lon", "notes"] },
    ]);
  });

  it("keeps a selected-fields popup limited to queried columns", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    expect(
      getMapReads([
        {
          ...layer,
          popup: {
            columnIds: [layer.source.queryColumns[0]!.id],
            action: undefined,
          },
          source: {
            ...layer.source,
            sourceColumns: datasetColumns.map(
              QueryColumn.makeFromDatasetColumn,
            ),
          },
        },
      ]),
    ).toEqual([{ datasetId: dataset.id, columnNames: ["lat", "lon"] }]);
  });

  it("counts a renamed match column of a located layer under its current name", () => {
    const { map, dataset, datasetColumns } = createMapPublicationFixture();
    const matchColumn = { ...datasetColumns[2]!, name: "address quality" };
    const config = withLocatedDatasetDefaults({
      mapConfig: map.config,
      locatedDatasets: new Map([[dataset.id, matchColumn.id]]),
      datasetColumns: [...datasetColumns.slice(0, 2), matchColumn],
    });

    expect(getMapReads(config.layers)).toEqual([
      {
        datasetId: dataset.id,
        columnNames: ["lat", "lon", "address quality"],
      },
    ]);
  });

  it("keeps a displaced layer limited to queried columns", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    expect(
      getMapReads([
        MapLayer.withSensitivity(
          {
            ...layer,
            source: {
              ...layer.source,
              sourceColumns: datasetColumns.map(
                QueryColumn.makeFromDatasetColumn,
              ),
            },
          },
          { mode: "jitter", radiusMeters: 100 },
        ),
      ]),
    ).toEqual([{ datasetId: dataset.id, columnNames: ["lat", "lon"] }]);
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
    expect(getMapReads([source, buffer])).toEqual([
      { datasetId: dataset.id, columnNames: ["lat", "lon", "notes"] },
    ]);
  });

  it("counts all mapped datasets of a case type with unknown columns", () => {
    const fixture = createMapPublicationFixture();
    const concept = createConceptPublicationFixture(fixture);
    const secondDatasetId = uuid<Dataset.Id>();
    expect(
      getMapReadsWithMetadata({
        layers: [concept.layer],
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
      }),
    ).toEqual([
      { datasetId: fixture.dataset.id, columnNames: "unknown" },
      { datasetId: secondDatasetId, columnNames: "unknown" },
    ]);
  });

  it.each([true, false])(
    "keeps unknown reads with mixed sources, concept first: %s",
    (conceptFirst) => {
      const fixture = createMapPublicationFixture();
      const concept = createConceptPublicationFixture(fixture);
      const layers = conceptFirst
        ? [concept.layer, fixture.layer]
        : [fixture.layer, concept.layer];
      expect(getMapReadsWithMetadata({ layers, ...concept })).toEqual([
        { datasetId: fixture.dataset.id, columnNames: "unknown" },
      ]);
    },
  );

  it("counts hidden layers that can supply spatial filters", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(getMapReads([{ ...layer, isVisible: false }])).toEqual([
      { datasetId: dataset.id, columnNames: ["lat", "lon"] },
    ]);
  });

  it("uses unknown columns for a nested query", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(
      getMapReads([
        {
          ...layer,
          source: {
            ...layer.source,
            nestedSubquery: {
              type: "subquery",
              id: "inner",
              sql: "SELECT 1",
              alias: "t",
            },
          },
        },
      ]),
    ).toEqual([{ datasetId: dataset.id, columnNames: "unknown" }]);
  });

  it("uses unknown columns for a joined query", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(
      getMapReads([
        {
          ...layer,
          source: {
            ...layer.source,
            joins: [
              {
                id: "join",
                kind: "cross",
                target: { type: "table", tableName: dataset.id },
                on: [],
              },
            ],
          },
        },
      ]),
    ).toEqual([{ datasetId: dataset.id, columnNames: "unknown" }]);
  });

  it.each(["joinToBoundaries", "aggregatePointsToBoundaries"] as const)(
    "counts boundary datasets for %s without column names",
    (bindingType) => {
      const boundaryDatasetId = uuid<Dataset.Id>();
      const area: MapLayer.T = {
        ...MapLayer.createArea("ZIP codes"),
        geoBinding: {
          ...(bindingType === "joinToBoundaries"
            ? {
                type: bindingType,
                dataKeyColumn: uuid<QueryColumn.Id>(),
                matching: "exact" as const,
              }
            : {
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
      expect(getMapReads([area])).toEqual([
        { datasetId: boundaryDatasetId, columnNames: "unknown" },
      ]);
    },
  );

  it("returns no reads for a layer without a source or boundary", () => {
    expect(getMapReads([MapLayer.makeEmpty("Draft")])).toEqual([]);
  });
});
