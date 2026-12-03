import { match } from "ts-pattern";
import { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import { ValuePickerRule } from "$/models/ontology/ValuePickerRule/ValuePickerRule";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping.types";
import type { ConceptAttributeValueRule } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import type { ConceptRelationMetadata } from "@/clients/qetl/QueryMediator/conceptRelation/makeConceptAttributeColumnsFromMetadata";

/** Each contributing dataset's key column, by dataset id. */
export type PrimaryKeyColumnNameByDatasetId = Record<
  Dataset.Id,
  string | undefined
>;

/**
 * Whether a date column loads as a `TIMESTAMP WITH TIME ZONE`. It keeps the
 * zoned type its file was detected with only while its stored type is still
 * `timestamp`.
 */
function _isZonedTimestampColumn(column: DatasetColumn.T): boolean {
  return (
    column.dataType === "timestamp" &&
    (column.detectedDataType === "TIMESTAMP_TZ" ||
      column.detectedDataType === "TIMESTAMP WITH TIME ZONE")
  );
}

/**
 * The date column a per-period field's mapping names, checked to exist, to
 * belong to the dataset the mapping reads, and to be a date or timestamp.
 */
function _findBucketColumn(
  options: Readonly<{
    mapping: DatasetColumnMapping & { bucketColumnId: DatasetColumn.Id };
    metadata: ConceptRelationMetadata;
    field: string;
  }>,
): DatasetColumn.T {
  const { mapping, metadata, field } = options;
  const bucketColumn = metadata.datasetColumnsById[mapping.bucketColumnId];
  if (!bucketColumn) {
    throw new Error(
      `${field} groups its rows by date column '${mapping.bucketColumnId}', ` +
        `which does not exist.`,
    );
  }
  if (bucketColumn.datasetId !== mapping.datasetId) {
    throw new Error(
      `${field} groups its rows by column '${bucketColumn.name}' of dataset ` +
        `'${bucketColumn.datasetId}', not of the dataset it reads ` +
        `('${mapping.datasetId}').`,
    );
  }
  if (!ConceptAttribute.isBucketDateColumnType(bucketColumn.dataType)) {
    throw new Error(
      `${field} groups its rows by column '${bucketColumn.name}', which is ` +
        `'${bucketColumn.dataType}', not a date or timestamp.`,
    );
  }
  return bucketColumn;
}

/**
 * A per-period field's period and the date column it groups its rows by.
 * Fails closed when the period or date column is missing or invalid.
 */
function _buildBucket(
  options: Readonly<{
    attribute: ConceptAttribute.T;
    mapping: DatasetColumnMapping;
    metadata: ConceptRelationMetadata;
  }>,
): Pick<
  Extract<ConceptAttributeValueRule, { valueShape: "bucketed_list" }>,
  "bucketGrain" | "bucketColumnName" | "isBucketColumnZoned"
> {
  const { attribute, mapping, metadata } = options;
  const field = `Concept attribute '${attribute.name}' (${attribute.id})`;
  if (attribute.bucketGrain === undefined) {
    throw new Error(`${field} has no period.`);
  }
  const { bucketColumnId } = mapping;
  if (bucketColumnId === undefined) {
    throw new Error(
      `${field} keeps one value per ${attribute.bucketGrain}, but its ` +
        `mapping names no date column.`,
    );
  }
  const bucketColumn = _findBucketColumn({
    mapping: { ...mapping, bucketColumnId },
    metadata,
    field,
  });
  return {
    bucketGrain: attribute.bucketGrain,
    bucketColumnName: bucketColumn.name,
    isBucketColumnZoned: _isZonedTimestampColumn(bucketColumn),
  };
}

/** Throws when a field without a period has a mapping naming a date column. */
function _assertNoStrayBucketColumn(
  options: Readonly<{
    attribute: ConceptAttribute.T;
    mapping: DatasetColumnMapping;
    valueShape: ConceptAttribute.ValueShape;
  }>,
): void {
  const { attribute, mapping, valueShape } = options;
  if (valueShape !== "bucketed_list" && mapping.bucketColumnId !== undefined) {
    throw new Error(
      `Concept attribute '${attribute.name}' (${attribute.id}) has no ` +
        `period, but its mapping names date column '${mapping.bucketColumnId}'.`,
    );
  }
}

/** Resolves a dataset-column attribute's value shape, rule, and bucket info. */
export function getValueRuleForMapping(
  options: Readonly<{
    attribute: ConceptAttribute.T;
    mapping: DatasetColumnMapping;
    metadata: ConceptRelationMetadata;
  }>,
): ConceptAttributeValueRule {
  const { attribute, mapping } = options;
  const ruleType = mapping.valuePickerRuleType;
  const valueShape = ConceptAttribute.getValueShape(attribute);
  _assertNoStrayBucketColumn({ attribute, mapping, valueShape });
  return match(valueShape)
    .returnType<ConceptAttributeValueRule>()
    .with("single", () => {
      if (ruleType === undefined) {
        throw new Error(
          `Concept attribute '${attribute.name}' (${attribute.id}) keeps one ` +
            `value, but its mapping names no value rule.`,
        );
      }
      return { valueShape: "single", valuePickerRuleType: ruleType };
    })
    .with("list", () => {
      return { valueShape: "list" };
    })
    .with("bucketed_list", () => {
      if (ruleType === undefined) {
        throw new Error(
          `Concept attribute '${attribute.name}' (${attribute.id}) keeps ` +
            `one value per period, but its mapping names no value rule.`,
        );
      }
      return {
        valueShape: "bucketed_list",
        valuePickerRuleType: ruleType,
        ..._buildBucket(options),
      };
    })
    .exhaustive();
}

/** Throws when a rule is disallowed for its dataset column's current type. */
export function assertRuleAllowedForColumn(
  options: Readonly<{
    attribute: ConceptAttribute.T;
    valueRule: ConceptAttributeValueRule;
    datasetColumn: DatasetColumn.T;
  }>,
): void {
  const { attribute, valueRule, datasetColumn } = options;
  if (valueRule.valueShape === "list") {
    return;
  }
  const { valuePickerRuleType } = valueRule;
  if (
    ValuePickerRule.isAllowedForColumnType({
      ruleType: valuePickerRuleType,
      columnDataType: datasetColumn.dataType,
    })
  ) {
    return;
  }
  throw new Error(
    `Concept attribute '${attribute.name}' (${attribute.id}) applies ` +
      `'${valuePickerRuleType}' to dataset column ` +
      `'${datasetColumn.name}', whose type '${datasetColumn.dataType}' ` +
      `does not allow it.`,
  );
}

/** Looks up the dataset column a mapping names, failing closed if missing. */
export function getDatasetColumnForMapping(
  options: Readonly<{
    attribute: ConceptAttribute.T;
    mapping: DatasetColumnMapping;
    metadata: ConceptRelationMetadata;
  }>,
): DatasetColumn.T {
  const { attribute, mapping, metadata } = options;
  const datasetColumn = metadata.datasetColumnsById[mapping.datasetColumnId];
  if (!datasetColumn) {
    throw new Error(
      `Concept attribute '${attribute.name}' (${attribute.id}) is mapped to ` +
        `dataset column '${mapping.datasetColumnId}', which does not exist.`,
    );
  }
  return datasetColumn;
}

/** Looks up a mapping's dataset identifier key column, throwing if absent. */
export function getPrimaryKeyColumnNameForMapping(
  options: Readonly<{
    attribute: ConceptAttribute.T;
    mapping: DatasetColumnMapping;
    primaryKeyColumnNameByDatasetId: PrimaryKeyColumnNameByDatasetId;
  }>,
): string {
  const { attribute, mapping } = options;
  const primaryKeyColumnName =
    options.primaryKeyColumnNameByDatasetId[mapping.datasetId];
  if (primaryKeyColumnName === undefined) {
    throw new Error(
      `Concept attribute '${attribute.name}' (${attribute.id}) reads dataset ` +
        `'${mapping.datasetId}', which has no identifier attribute mapped ` +
        `into it, so its rows cannot be matched to an individual.`,
    );
  }
  return primaryKeyColumnName;
}
