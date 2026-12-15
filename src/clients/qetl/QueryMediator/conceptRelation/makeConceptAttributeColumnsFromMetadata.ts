import { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import { DuckDbDataTypeUtils } from "@/clients/DuckDbClient/DuckDbDataType";
import {
  assertRuleAllowedForColumn,
  getDatasetColumnForMapping,
  getPrimaryKeyColumnNameForMapping,
  getValueRuleForMapping,
} from "@/clients/qetl/QueryMediator/conceptRelation/conceptAttributeValueRuleHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { AttributeMapping } from "$/models/ontology/AttributeMapping/AttributeMapping.types";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping.types";
import type { ConceptAttributeColumn } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import type { PrimaryKeyColumnNameByDatasetId } from "@/clients/qetl/QueryMediator/conceptRelation/conceptAttributeValueRuleHelpers";

/** The ontology rows one concept's relation columns are derived from. */
export type ConceptRelationMetadata = {
  /** Every attribute of the concept. Each becomes exactly one column. */
  attributes: ConceptAttribute.T[];
  /** Every mapping that populates one of those attributes, of any type. */
  mappings: AttributeMapping[];
  /** Every dataset column those mappings name, keyed by id. */
  datasetColumnsById: Record<DatasetColumn.Id, DatasetColumn.T | undefined>;
};

/** One attribute's column, and the dataset it reads. */
type BuiltAttributeColumn = {
  column: ConceptAttributeColumn;
  contributingDatasetId: Dataset.Id | undefined;
};

/** One attribute whose name collided with an earlier one, and its new name. */
export type RenamedConceptAttributeColumn = {
  attributeId: ConceptAttribute.Id;
  requestedName: string;
  emittedName: string;
};

/** A concept's relation columns, and the datasets they read. */
export type ConceptAttributeColumns = {
  attributeColumns: ConceptAttributeColumn[];
  /**
   * The datasets the columns read. These must be loaded into DuckDB before the
   * view is created, because the view binds its `ava_rows_` sources at
   * creation time rather than at query time.
   */
  contributingDatasetIds: Dataset.Id[];
  /** Collisions this call renamed around. */
  renamedColumns: RenamedConceptAttributeColumn[];
};

/** Narrows a mapping to the dataset-column arm. */
function _isDatasetColumnMapping(
  mapping: Readonly<AttributeMapping>,
): mapping is DatasetColumnMapping {
  return mapping.type === "dataset_column";
}

/**
 * Every dataset-column mapping for one attribute, ordered by dataset id then
 * mapping id so an attribute with several mappings always reads the same one.
 */
function _getDatasetColumnMappingsForAttribute(
  options: Readonly<{
    attributeId: ConceptAttribute.Id;
    mappings: readonly AttributeMapping[];
  }>,
): DatasetColumnMapping[] {
  return options.mappings
    .filter(_isDatasetColumnMapping)
    .filter((mapping) => {
      return mapping.conceptAttributeId === options.attributeId;
    })
    .sort((left, right) => {
      return (
        left.datasetId.localeCompare(right.datasetId) ||
        left.id.localeCompare(right.id)
      );
    });
}

/**
 * The dataset column that carries each contributing dataset's entity key.
 * A dataset reached by two identifier attributes is resolved by attribute
 * order so two runs pick the same key column.
 */
function _getPrimaryKeyColumnNameByDatasetId(
  metadata: Readonly<ConceptRelationMetadata>,
): PrimaryKeyColumnNameByDatasetId {
  const identifierAttributes = metadata.attributes
    .filter((attribute) => {
      return (
        attribute.isIdentifier && attribute.mappingType === "dataset_column"
      );
    })
    .sort(ConceptAttribute.compareInViewOrder);

  const primaryKeyColumnNameByDatasetId: PrimaryKeyColumnNameByDatasetId = {};
  identifierAttributes.forEach((attribute) => {
    _getDatasetColumnMappingsForAttribute({
      attributeId: attribute.id,
      mappings: metadata.mappings,
    }).forEach((mapping) => {
      // First writer wins, which is what makes attribute order decide.
      if (primaryKeyColumnNameByDatasetId[mapping.datasetId] !== undefined) {
        return;
      }
      const datasetColumn =
        metadata.datasetColumnsById[mapping.datasetColumnId];
      if (datasetColumn) {
        primaryKeyColumnNameByDatasetId[mapping.datasetId] = datasetColumn.name;
      }
    });
  });
  return primaryKeyColumnNameByDatasetId;
}

/** The typed column an attribute with nothing to read becomes. */
function _buildUnmappedColumn(
  attribute: Readonly<ConceptAttribute.T>,
): ConceptAttributeColumn {
  return {
    kind: "unmapped",
    attributeId: attribute.id,
    attributeName: attribute.name,
    duckDbDataType: DuckDbDataTypeUtils.fromDatasetColumnType(
      attribute.dataType,
    ),
    valueShape: ConceptAttribute.getValueShape(attribute),
  };
}

type BuildMappedAttributeColumnOptions = {
  attribute: ConceptAttribute.T;
  mapping: DatasetColumnMapping;
  metadata: ConceptRelationMetadata;
  primaryKeyColumnNameByDatasetId: PrimaryKeyColumnNameByDatasetId;
};

/**
 * The column a dataset-column attribute becomes, once its mapping, dataset
 * column, value rule, and dataset key have each been checked.
 */
function _buildMappedAttributeColumn(
  options: Readonly<BuildMappedAttributeColumnOptions>,
): ConceptAttributeColumn {
  const { attribute, mapping, metadata } = options;
  const datasetColumn = getDatasetColumnForMapping({
    attribute,
    mapping,
    metadata,
  });
  const valueRule = getValueRuleForMapping({ attribute, mapping, metadata });
  assertRuleAllowedForColumn({ attribute, valueRule, datasetColumn });

  return {
    kind: "dataset_column",
    attributeId: attribute.id,
    attributeName: attribute.name,
    selectColumnName: datasetColumn.name,
    datasetId: mapping.datasetId,
    columnDataType: datasetColumn.dataType,
    primaryKeyColumnName: getPrimaryKeyColumnNameForMapping({
      attribute,
      mapping,
      primaryKeyColumnNameByDatasetId: options.primaryKeyColumnNameByDatasetId,
    }),
    ...valueRule,
  };
}

/** Turns one attribute into the column the concept's view emits for it. */
function _buildAttributeColumn(
  options: Readonly<{
    attribute: ConceptAttribute.T;
    metadata: ConceptRelationMetadata;
    primaryKeyColumnNameByDatasetId: PrimaryKeyColumnNameByDatasetId;
  }>,
): BuiltAttributeColumn {
  const { attribute, metadata } = options;
  const mapping = _getDatasetColumnMappingsForAttribute({
    attributeId: attribute.id,
    mappings: metadata.mappings,
  })[0];

  if (attribute.mappingType === "manual_entry" || mapping === undefined) {
    return {
      column: _buildUnmappedColumn(attribute),
      contributingDatasetId: undefined,
    };
  }

  return {
    column: _buildMappedAttributeColumn({ ...options, mapping }),
    contributingDatasetId: mapping.datasetId,
  };
}

/**
 * Turns one concept's ontology rows into the columns its DuckDB view emits.
 * Emits one column per attribute, never one per mapping.
 */
export function makeConceptAttributeColumnsFromMetadata(
  metadata: Readonly<ConceptRelationMetadata>,
): ConceptAttributeColumns {
  const primaryKeyColumnNameByDatasetId =
    _getPrimaryKeyColumnNameByDatasetId(metadata);
  const orderedAttributes = [...metadata.attributes].sort(
    ConceptAttribute.compareInViewOrder,
  );
  const viewColumnNames = ConceptAttribute.getViewColumnNames(
    metadata.attributes,
  );

  const attributeColumns: ConceptAttributeColumn[] = [];
  const contributingDatasetIds = new Set<Dataset.Id>();
  const renamedColumns: RenamedConceptAttributeColumn[] = [];

  orderedAttributes.forEach((attribute) => {
    const { column, contributingDatasetId } = _buildAttributeColumn({
      attribute,
      metadata,
      primaryKeyColumnNameByDatasetId,
    });
    if (contributingDatasetId !== undefined) {
      contributingDatasetIds.add(contributingDatasetId);
    }
    const emittedName =
      viewColumnNames.get(attribute.id)?.columnName ?? column.attributeName;
    if (emittedName !== column.attributeName) {
      renamedColumns.push({
        attributeId: attribute.id,
        requestedName: column.attributeName,
        emittedName,
      });
    }
    attributeColumns.push({ ...column, attributeName: emittedName });
  });

  return {
    attributeColumns,
    contributingDatasetIds: [...contributingDatasetIds].sort(),
    renamedColumns,
  };
}
