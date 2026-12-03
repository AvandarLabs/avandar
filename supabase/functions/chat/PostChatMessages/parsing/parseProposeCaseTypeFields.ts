import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";
import { DatasetColumnMappings } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMappings.ts";
import { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute.ts";
import { ValuePickerRule } from "$/models/ontology/ValuePickerRule/ValuePickerRule.ts";
import type {
  ChatCaseBucketGrain,
  ChatCaseValuePickerRuleType,
  ChatCaseValueShape,
  ChatProposedCaseAttribute,
} from "$/types/chat.types.ts";
import type { DatasetColumn } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * The catalog columns' ids, datasets, and Ava types, as `dataset_columns`
 * stores them.
 */
export type CatalogColumn = Pick<
  DatasetColumn,
  "id" | "dataset_id" | "data_type"
>;

/** A catalog column's dataset and Ava data type. */
export type CatalogColumnInfo = Readonly<{
  datasetId: string;
  dataType: AvaDataType.T;
}>;

/** Each catalog column's dataset and Ava data type, by column id. */
export type ColumnInfosById = ReadonlyMap<string, CatalogColumnInfo>;

/** Indexes catalog columns by id with their dataset and valid Ava data type. */
export function createColumnInfosByIdFromColumns(
  columns: readonly CatalogColumn[],
): ColumnInfosById {
  return new Map(
    columns.flatMap((column) => {
      const dataType = AvaDataType.Types.find((type) => {
        return type === column.data_type;
      });
      return column.id && dataType
        ? [[column.id, { datasetId: column.dataset_id, dataType }] as const]
        : [];
    }),
  );
}

/** Returns a trimmed non-empty string, or undefined. */
export function asTrimmedString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

/** Returns a trimmed UUID string, or undefined. */
export function asUuid(value: unknown): string | undefined {
  const text = asTrimmedString(value);
  return text && UUID_RE.test(text) ? text : undefined;
}

/**
 * Unknown rules fall back to the default instead of failing the draft: the
 * user can correct the picker in the card, so a bad guess is not worth
 * discarding an otherwise usable attribute.
 */
function _asValuePickerRuleType(value: unknown): ChatCaseValuePickerRuleType {
  const text = asTrimmedString(value);
  return (
    DatasetColumnMappings.ValuePickerTypes.find((rule) => {
      return rule === text;
    }) ?? ValuePickerRule.DEFAULT_RULE_TYPE
  );
}

/**
 * Anything but an explicit list keeps one value, which is the safe reading
 * of a malformed proposal: the user can still switch it in the card.
 */
function _asValueShape(value: unknown): ChatCaseValueShape {
  return value === "list" ? "list" : "single";
}

function _asBucketGrain(value: unknown): ChatCaseBucketGrain | undefined {
  const text = asTrimmedString(value);
  return ConceptAttribute.BUCKET_GRAINS.find((bucketGrain) => {
    return bucketGrain === text;
  });
}

/**
 * The id of a date or timestamp column of `datasetId`, when the catalog lists
 * the column as one. A column the catalog does not list is refused, unlike a
 * value column: a per-period field cannot be built without a date column, so
 * the proposal falls back to one value instead of reaching the client with a
 * column it would have to refuse.
 */
function _asCatalogBucketColumnId(
  options: Readonly<{
    rawColumnId: unknown;
    datasetId: string;
    columnInfosById: ColumnInfosById;
  }>,
): string | undefined {
  const columnId = asUuid(options.rawColumnId);
  const column = columnId ? options.columnInfosById.get(columnId) : undefined;
  return columnId &&
    column?.datasetId === options.datasetId &&
    ConceptAttribute.isBucketDateColumnType(column.dataType)
    ? columnId
    : undefined;
}

/**
 * An attribute's shape and, for a per-period one, its period and date
 * column. A per-period proposal without a known period and a date column of
 * the same dataset falls back to one value, like an unknown rule: the user
 * can still choose a period in the card. A period sent with any other shape
 * is dropped.
 */
export function parseValueShape(
  options: Readonly<{
    record: Readonly<Record<string, unknown>>;
    datasetId: string;
    columnInfosById: ColumnInfosById;
  }>,
): Pick<
  ChatProposedCaseAttribute,
  "valueShape" | "bucketGrain" | "bucketColumnId"
> {
  const { record } = options;
  if (record.valueShape !== "bucketed_list") {
    return { valueShape: _asValueShape(record.valueShape) };
  }
  const bucketGrain = _asBucketGrain(record.bucketGrain);
  const bucketColumnId = _asCatalogBucketColumnId({
    rawColumnId: record.bucketColumnId,
    datasetId: options.datasetId,
    columnInfosById: options.columnInfosById,
  });
  return bucketGrain && bucketColumnId
    ? { valueShape: "bucketed_list", bucketGrain, bucketColumnId }
    : { valueShape: "single" };
}

/**
 * The model's rule, unless the column's type does not allow it, in which
 * case the rule every type allows. A column the catalog does not list keeps
 * the model's rule: the client drops that attribute when it resolves columns.
 */
export function toCatalogAllowedRuleType(
  options: Readonly<{
    rawRuleType: unknown;
    columnDataType: AvaDataType.T | undefined;
  }>,
): ChatCaseValuePickerRuleType {
  const ruleType = _asValuePickerRuleType(options.rawRuleType);
  return options.columnDataType
    ? ValuePickerRule.toAllowedRuleType({
        ruleType,
        columnDataType: options.columnDataType,
      })
    : ruleType;
}
