import { Model } from "@avandar/models";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { DatasetColumnMappingParsers } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMappingParsers";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { DASHBOARD } from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import { createDataset } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";

type MapPublicationFixture = {
  dashboard: Dashboard.T;
  map: AvaMap.T;
  dataset: Dataset.T;
  datasetColumns: DatasetColumn.T[];
  layer: MapLayer.Standard;
};

function _makeDatasetColumns({
  dataset,
  columnNames,
}: Readonly<{
  dataset: Dataset.T;
  columnNames: readonly [string, string, string];
}>): DatasetColumn.T[] {
  return columnNames.map((name, columnIdx) => {
    return Model.make("DatasetColumn", {
      id: uuid<DatasetColumn.Id>(),
      datasetId: dataset.id,
      workspaceId: dataset.workspaceId,
      createdAt: dataset.createdAt,
      updatedAt: dataset.updatedAt,
      name,
      originalName: name,
      originalDataType: columnIdx === 2 ? "VARCHAR" : "DOUBLE",
      dataType: columnIdx === 2 ? ("varchar" as const) : ("double" as const),
      detectedDataType:
        columnIdx === 2 ? ("VARCHAR" as const) : ("DOUBLE" as const),
      description: undefined,
      columnIdx,
    });
  });
}

function _makeMap({
  dataset,
  layer,
}: Readonly<{ dataset: Dataset.T; layer: MapLayer.Standard }>): AvaMap.T {
  return Model.make("AvaMap", {
    id: uuid<AvaMap.Id>(),
    name: "Clinics map",
    workspaceId: dataset.workspaceId,
    ownerId: dataset.ownerId,
    ownerProfileId: dataset.ownerProfileId,
    createdAt: dataset.createdAt,
    updatedAt: dataset.updatedAt,
    description: undefined,
    isPublic: false,
    isRestricted: false,
    slug: undefined,
    config: { ...AvaMapConfig.makeEmpty(), layers: [layer] },
  });
}

function _makeMapDashboard(map: AvaMap.T) {
  return {
    ...DASHBOARD,
    config: {
      content: [
        { type: "Map" as const, props: { id: "Map-1", mapId: map.id } },
        { type: "Map" as const, props: { id: "Map-2", mapId: map.id } },
      ],
    },
  };
}

/** A saved point map whose metadata belongs to its source and workspace. */
export function createMapPublicationFixture(
  options: Readonly<{
    name?: string;
    columnNames?: readonly [string, string, string];
  }> = {},
): MapPublicationFixture {
  const dataset = {
    ...createDataset(),
    workspaceId: DASHBOARD.workspaceId,
    name: options.name ?? "Clinics",
  };
  const datasetColumns = _makeDatasetColumns({
    dataset,
    columnNames: options.columnNames ?? ["lat", "lon", "notes"],
  });
  const [latitude, longitude] = datasetColumns.map(
    QueryColumn.makeFromDatasetColumn,
  );
  const empty = MapLayer.makeEmpty("Clinics");
  const layer: MapLayer.Standard = {
    ...empty,
    source: {
      ...empty.source,
      dataSource: dataset,
      queryColumns: [latitude!, longitude!],
    },
    geoBinding: {
      type: "latLngColumns",
      latitude: latitude!.id,
      longitude: longitude!.id,
    },
  };
  const map = _makeMap({ dataset, layer });
  return {
    dataset,
    datasetColumns,
    layer,
    map,
    dashboard: _makeMapDashboard(map),
  };
}

function _makeContributorJoin({
  primaryId,
  tableName,
  kind,
}: Readonly<{
  primaryId: string;
  tableName: string;
  kind: "join" | "subqueryJoin";
}>) {
  return {
    id: "eligible-clinics",
    kind: "inner" as const,
    target:
      kind === "join"
        ? { type: "table" as const, tableName, alias: "eligibility" }
        : {
            type: "subquery" as const,
            subqueryId: `SELECT group_id FROM "${tableName}"`,
            alias: "eligibility",
          },
    on: [
      {
        type: "equality" as const,
        leftColumn: "lat",
        leftTable: primaryId,
        rightColumn: "group_id",
        rightTable: "eligibility",
      },
    ],
  };
}

/** A point query whose rows depend on a second relation's matching keys. */
export function createMapLayerWithContributor(
  options: Readonly<{
    layer: MapLayer.Standard;
    tableName: string;
    kind: "join" | "nested" | "subqueryJoin";
  }>,
): MapLayer.Standard {
  const { layer, tableName, kind } = options;
  const primaryId = layer.source.dataSource!.id;
  return {
    ...layer,
    popup: { columnIds: [], action: undefined },
    source: {
      ...layer.source,
      ...(kind === "nested"
        ? {
            nestedSubquery: {
              type: "subquery" as const,
              id: "nested-clinics",
              alias: "clinics",
              sql: `SELECT a.* FROM "${primaryId}" a JOIN "${tableName}" b ON a.lat = b.group_id`,
            },
          }
        : { joins: [_makeContributorJoin({ primaryId, tableName, kind })] }),
    },
  };
}

function _makeConceptAttributes({
  conceptId,
  dataset,
  datasetColumns,
}: Readonly<{
  conceptId: Concept.Id;
  dataset: Dataset.T;
  datasetColumns: readonly DatasetColumn.T[];
}>): ConceptAttribute.T[] {
  return datasetColumns.map((column) => {
    return Model.make("ConceptAttribute", {
      id: uuid<ConceptAttribute.Id>(),
      conceptId,
      workspaceId: dataset.workspaceId,
      name: column.name,
      description: undefined,
      createdAt: dataset.createdAt,
      updatedAt: dataset.updatedAt,
      dataType: column.dataType,
      mappingType: "dataset_column" as const,
      isLabel: column.name === "notes",
      isIdentifier: false,
      allowManualEdit: false,
      isArray: false,
      bucketGrain: undefined,
    });
  });
}

function _makeConcept(dataset: Readonly<Dataset.T>): Concept.T {
  return Model.make("Concept", {
    id: uuid<Concept.Id>(),
    workspaceId: dataset.workspaceId,
    ownerId: dataset.ownerId,
    name: "Clinics",
    description: undefined,
    createdAt: dataset.createdAt,
    updatedAt: dataset.updatedAt,
    allowManualCreation: true,
    defaultStatusId: uuid<Concept.T["defaultStatusId"]>(),
  });
}

function _makeConceptColumnMappings({
  dataset,
  datasetColumns,
  conceptAttributes,
}: Readonly<{
  dataset: Dataset.T;
  datasetColumns: DatasetColumn.T[];
  conceptAttributes: ConceptAttribute.T[];
}>): DatasetColumnMapping.T[] {
  return conceptAttributes.map((attribute, index) => {
    return DatasetColumnMappingParsers.fromDBReadToModelRead({
      id: uuid(),
      workspace_id: dataset.workspaceId,
      concept_attribute_id: attribute.id,
      dataset_id: dataset.id,
      dataset_column_id: datasetColumns[index]!.id,
      bucket_column_id: null,
      value_picker_rule_type: "first",
      created_at: dataset.createdAt,
      updated_at: dataset.updatedAt,
    });
  });
}

/** A case type whose fields use complete dataset-column mapping rows. */
export function createConceptPublicationFixture(
  fixture: Readonly<MapPublicationFixture>,
): {
  layer: MapLayer.Standard;
  conceptAttributes: ConceptAttribute.T[];
  datasetColumnMappings: DatasetColumnMapping.T[];
} {
  const { dataset, datasetColumns, layer } = fixture;
  const concept = _makeConcept(dataset);
  const conceptAttributes = _makeConceptAttributes({
    conceptId: concept.id,
    dataset,
    datasetColumns,
  });
  const [latitude, longitude] =
    QueryColumn.makeFromConceptAttributes(conceptAttributes);
  return {
    conceptAttributes,
    datasetColumnMappings: _makeConceptColumnMappings({
      dataset,
      datasetColumns,
      conceptAttributes,
    }),
    layer: {
      ...layer,
      source: {
        ...layer.source,
        dataSource: concept,
        queryColumns: [latitude!, longitude!],
      },
      geoBinding: {
        type: "latLngColumns",
        latitude: latitude!.id,
        longitude: longitude!.id,
      },
    },
  };
}
