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

/** A saved point map whose metadata belongs to its source and workspace. */
export function createMapPublicationFixture(): MapPublicationFixture {
  const dataset = {
    ...createDataset(),
    workspaceId: DASHBOARD.workspaceId,
    name: "Clinics",
  };
  const datasetColumns = ["lat", "lon", "notes"].map((name, columnIdx) => {
    return Model.make("DatasetColumn", {
      id: uuid<DatasetColumn.Id>(),
      datasetId: dataset.id,
      workspaceId: dataset.workspaceId,
      createdAt: dataset.createdAt,
      updatedAt: dataset.updatedAt,
      name,
      originalName: name,
      originalDataType: name === "notes" ? "VARCHAR" : "DOUBLE",
      dataType: name === "notes" ? ("varchar" as const) : ("double" as const),
      detectedDataType:
        name === "notes" ? ("VARCHAR" as const) : ("DOUBLE" as const),
      description: undefined,
      columnIdx,
    });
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
  const map: AvaMap.T = Model.make("AvaMap", {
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
  return {
    dataset,
    datasetColumns,
    layer,
    map,
    dashboard: {
      ...DASHBOARD,
      config: {
        content: [
          { type: "Map", props: { id: "Map-1", mapId: map.id } },
          { type: "Map", props: { id: "Map-2", mapId: map.id } },
        ],
      },
    },
  };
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
  const concept: Concept.T = Model.make("Concept", {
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
  const conceptAttributes = datasetColumns.map((column) => {
    return Model.make("ConceptAttribute", {
      id: uuid<ConceptAttribute.Id>(),
      conceptId: concept.id,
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
  const [latitude, longitude] =
    QueryColumn.makeFromConceptAttributes(conceptAttributes);
  return {
    conceptAttributes,
    datasetColumnMappings: conceptAttributes.map((attribute, index) => {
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
