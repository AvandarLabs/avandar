import { randomUUID } from "node:crypto";
import {
  deleteSeededCaseType,
  getDatasetColumnIdForCaseTypeSeed,
  seedCaseTypeWithAttributes,
} from "./caseTypeSeedCoreHelpers";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type {
  SeedCaseTypeAttribute,
  SeededCaseType,
} from "./caseTypeSeedCoreHelpers";

export type { SeededCaseType };

type SeedCaseTypeOverDatasetOptions = {
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
  caseTypeName: string;
  datasetId: string;
  /** The dataset column whose values key, and label, each record. */
  keyColumnName: string;
  /** The name of the one attribute, read from `keyColumnName`. */
  keyAttributeName: string;
  /** One record per key, named after it. */
  recordKeys: readonly string[];
};

function _createKeySeedAttribute(options: {
  name: string;
  datasetColumnId: string;
}): SeedCaseTypeAttribute {
  return {
    id: randomUUID(),
    name: options.name,
    dataType: "varchar",
    isKey: true,
    isArray: false,
    valuePickerRuleType: "first",
    datasetColumnId: options.datasetColumnId,
  };
}

/**
 * Seeds a case type whose one attribute (the label and identifier) reads a
 * dataset column, with Active (the default) and Inactive statuses and one
 * record per key.
 */
async function _seedCaseTypeOverDataset(
  options: Readonly<SeedCaseTypeOverDatasetOptions>,
): Promise<SeededCaseType> {
  const { supabaseAdminClient, datasetId } = options;
  const keyColumnId = await getDatasetColumnIdForCaseTypeSeed({
    supabaseAdminClient,
    datasetId,
    columnName: options.keyColumnName,
  });
  return seedCaseTypeWithAttributes({
    supabaseAdminClient,
    workspaceId: options.workspaceId,
    caseTypeName: options.caseTypeName,
    datasetId,
    recordKeys: options.recordKeys,
    attributes: [
      _createKeySeedAttribute({
        name: options.keyAttributeName,
        datasetColumnId: keyColumnId,
      }),
    ],
  });
}

type SeedCaseTypeWithPerMonthFieldOptions = {
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
  caseTypeName: string;
  datasetId: string;
  /** The dataset column whose values key, and label, each record. */
  keyColumnName: string;
  keyAttributeName: string;
  /** The column averaged per month, and the field's name. */
  valueColumnName: string;
  fieldName: string;
  /** The date column that places each row in a month. */
  dateColumnName: string;
  /** One record per key, named after it. */
  recordKeys: readonly string[];
};

/**
 * Seeds a case type whose label and identifier reads `keyColumnName`, and
 * whose second field keeps the average of `valueColumnName` per month of
 * `dateColumnName`, with Active and Inactive statuses and one Active record
 * per key.
 */
async function _seedCaseTypeWithPerMonthField(
  options: Readonly<SeedCaseTypeWithPerMonthFieldOptions>,
): Promise<SeededCaseType> {
  const { supabaseAdminClient, datasetId } = options;
  const getColumnId = (columnName: string): Promise<string> => {
    return getDatasetColumnIdForCaseTypeSeed({
      supabaseAdminClient,
      datasetId,
      columnName,
    });
  };
  const [keyColumnId, valueColumnId, dateColumnId] = await Promise.all([
    getColumnId(options.keyColumnName),
    getColumnId(options.valueColumnName),
    getColumnId(options.dateColumnName),
  ]);
  return seedCaseTypeWithAttributes({
    supabaseAdminClient,
    workspaceId: options.workspaceId,
    caseTypeName: options.caseTypeName,
    datasetId,
    recordKeys: options.recordKeys,
    attributes: [
      _createKeySeedAttribute({
        name: options.keyAttributeName,
        datasetColumnId: keyColumnId,
      }),
      {
        id: randomUUID(),
        name: options.fieldName,
        // The type of each month's value: an average is a decimal.
        dataType: "double",
        isKey: false,
        isArray: true,
        bucketGrain: "month",
        valuePickerRuleType: "avg",
        datasetColumnId: valueColumnId,
        bucketColumnId: dateColumnId,
      },
    ],
  });
}

type SeedCaseTypeWithFieldsOptions = {
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
  caseTypeName: string;
  datasetId: string;
  /** The dataset column whose values key, and label, each record. */
  keyColumnName: string;
  keyAttributeName: string;
  /**
   * One field per entry, named after the dataset column it reads and
   * keeping the first value of that column for each record.
   */
  fields: ReadonlyArray<{
    columnName: string;
    dataType: SeedCaseTypeAttribute["dataType"];
  }>;
  /** One record per key, named after it. */
  recordKeys: readonly string[];
};

/**
 * Seeds a case type whose label and identifier reads `keyColumnName`, plus
 * one single-value field per entry of `fields`, with Active and Inactive
 * statuses and one Active record per key.
 */
async function _seedCaseTypeWithFields(
  options: Readonly<SeedCaseTypeWithFieldsOptions>,
): Promise<SeededCaseType> {
  const { supabaseAdminClient, datasetId } = options;
  const getColumnId = (columnName: string): Promise<string> => {
    return getDatasetColumnIdForCaseTypeSeed({
      supabaseAdminClient,
      datasetId,
      columnName,
    });
  };
  const [keyColumnId, fieldAttributes] = await Promise.all([
    getColumnId(options.keyColumnName),
    Promise.all(
      options.fields.map(async (field): Promise<SeedCaseTypeAttribute> => {
        return {
          id: randomUUID(),
          name: field.columnName,
          dataType: field.dataType,
          isKey: false,
          isArray: false,
          valuePickerRuleType: "first",
          datasetColumnId: await getColumnId(field.columnName),
        };
      }),
    ),
  ]);
  return seedCaseTypeWithAttributes({
    supabaseAdminClient,
    workspaceId: options.workspaceId,
    caseTypeName: options.caseTypeName,
    datasetId,
    recordKeys: options.recordKeys,
    attributes: [
      _createKeySeedAttribute({
        name: options.keyAttributeName,
        datasetColumnId: keyColumnId,
      }),
      ...fieldAttributes,
    ],
  });
}

/** Seeds and removes case types as E2E preconditions. */
export const CaseTypeSeedHelpers = {
  /**
   * Seeds a dataset-backed case type with Active and Inactive statuses and
   * one Active record per key.
   */
  seedCaseTypeOverDataset: _seedCaseTypeOverDataset,

  /**
   * Seeds a dataset-backed case type with a field that keeps one average
   * per month, and one Active record per key.
   */
  seedCaseTypeWithPerMonthField: _seedCaseTypeWithPerMonthField,

  /**
   * Seeds a dataset-backed case type with single-value fields named after
   * the columns they read, and one Active record per key.
   */
  seedCaseTypeWithFields: _seedCaseTypeWithFields,

  /** Deletes a seeded case type with its statuses and records. */
  deleteCaseType: deleteSeededCaseType,
};
