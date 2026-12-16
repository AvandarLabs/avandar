import { randomUUID } from "node:crypto";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { TablesInsert } from "$/types/database.types";

/** A seeded case type and its two statuses' ids. */
export type SeededCaseType = {
  conceptId: string;
  statusIdsByName: { Active: string; Inactive: string };
};

/** One dataset-backed attribute definition for seeding a case type. */
export type SeedCaseTypeAttribute = {
  id: string;
  name: string;
  dataType: "varchar" | "double" | "date";
  /** The label and identifier. A case type has exactly one. */
  isKey: boolean;
  isArray: boolean;
  /** Set for a per-period field. */
  bucketGrain?: "month";
  valuePickerRuleType: "first" | "avg";
  datasetColumnId: string;
  /** The date column that places each row in a period. */
  bucketColumnId?: string;
};

/** Options for seeding a dataset-backed case type. */
export type SeedCaseTypeOptions = {
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
  caseTypeName: string;
  datasetId: string;
  attributes: readonly SeedCaseTypeAttribute[];
  recordKeys: readonly string[];
};

async function _getWorkspaceOwnerId(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    workspaceId: string;
  }>,
): Promise<string> {
  const { data } = await options.supabaseAdminClient
    .from("workspaces")
    .select("owner_id")
    .eq("id", options.workspaceId)
    .single()
    .throwOnError();
  return data.owner_id;
}

/** Looks up a dataset column id by dataset and column name. */
export async function getDatasetColumnIdForCaseTypeSeed(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    datasetId: string;
    columnName: string;
  }>,
): Promise<string> {
  const { data } = await options.supabaseAdminClient
    .from("dataset_columns")
    .select("id")
    .eq("dataset_id", options.datasetId)
    .eq("name", options.columnName)
    .single()
    .throwOnError();
  return data.id;
}

function _buildSeedStatuses(
  options: Readonly<{
    workspaceId: string;
    conceptId: string;
    statusIds: SeededCaseType["statusIdsByName"];
  }>,
): Array<TablesInsert<"concept_statuses">> {
  const { workspaceId, conceptId, statusIds } = options;
  return [
    {
      id: statusIds.Active,
      workspace_id: workspaceId,
      concept_id: conceptId,
      name: "Active",
      description: "Open and being worked on.",
      color: "#40c057",
      position: 0,
    },
    {
      id: statusIds.Inactive,
      workspace_id: workspaceId,
      concept_id: conceptId,
      name: "Inactive",
      description: "No longer being worked on.",
      color: "#637c95",
      position: 1,
    },
  ];
}

function _buildSeedAttributeRow(
  options: Readonly<{
    workspaceId: string;
    conceptId: string;
    attribute: SeedCaseTypeAttribute;
  }>,
): TablesInsert<"concept_attributes"> {
  const { workspaceId, conceptId, attribute } = options;
  return {
    id: attribute.id,
    workspace_id: workspaceId,
    concept_id: conceptId,
    name: attribute.name,
    description: null,
    data_type: attribute.dataType,
    mapping_type: "dataset_column",
    is_label: attribute.isKey,
    is_identifier: attribute.isKey,
    is_array: attribute.isArray,
    allow_manual_edit: false,
    ...(attribute.bucketGrain === undefined
      ? {}
      : { bucket_grain: attribute.bucketGrain }),
  };
}

function _buildSeedMappingRow(
  options: Readonly<{
    workspaceId: string;
    datasetId: string;
    attribute: SeedCaseTypeAttribute;
  }>,
): TablesInsert<"attribute_mappings__dataset_column"> {
  const { workspaceId, datasetId, attribute } = options;
  return {
    workspace_id: workspaceId,
    concept_attribute_id: attribute.id,
    value_picker_rule_type: attribute.valuePickerRuleType,
    dataset_id: datasetId,
    dataset_column_id: attribute.datasetColumnId,
    ...(attribute.bucketColumnId === undefined
      ? {}
      : { bucket_column_id: attribute.bucketColumnId }),
  };
}

/** Deletes a seeded case type, which cascades to its statuses and records. */
export async function deleteSeededCaseType(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    conceptId: string;
  }>,
): Promise<void> {
  await options.supabaseAdminClient
    .from("concepts")
    .delete()
    .eq("id", options.conceptId)
    .throwOnError();
}

type InsertSeedRecordsOptions = {
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
  conceptId: string;
  statusId: string;
  recordKeys: readonly string[];
};

/**
 * Inserts one record per key, every one in the default status as a synced
 * record is. The spec's cleanup only sees a case type once its seed function
 * returns it, so a failed insert removes the case type here instead of
 * leaving it behind.
 */
async function _insertSeedRecords(
  options: Readonly<InsertSeedRecordsOptions>,
): Promise<void> {
  const { supabaseAdminClient, workspaceId, conceptId } = options;
  try {
    await supabaseAdminClient
      .from("individuals")
      .insert(
        options.recordKeys.map((key) => {
          return {
            workspace_id: workspaceId,
            concept_id: conceptId,
            external_id: key,
            name: key,
            status_id: options.statusId,
          };
        }),
      )
      .throwOnError();
  } catch (insertError) {
    await deleteSeededCaseType({ supabaseAdminClient, conceptId });
    throw insertError;
  }
}

/**
 * Seeds a dataset-backed case type through `rpc_concepts__create`, the same
 * single transaction the app uses, because a case type and its default status
 * reference each other and cannot be inserted one request at a time. It has
 * Active (the default) and Inactive statuses and one Active record per key.
 */
export async function seedCaseTypeWithAttributes(
  options: Readonly<SeedCaseTypeOptions>,
): Promise<SeededCaseType> {
  const { supabaseAdminClient, workspaceId, datasetId, attributes } = options;
  const ownerId = await _getWorkspaceOwnerId({
    supabaseAdminClient,
    workspaceId,
  });
  const conceptId = randomUUID();
  const statusIds = { Active: randomUUID(), Inactive: randomUUID() };

  await supabaseAdminClient
    .rpc("rpc_concepts__create", {
      p_concept: {
        id: conceptId,
        workspace_id: workspaceId,
        owner_id: ownerId,
        name: options.caseTypeName,
        description: null,
        allow_manual_creation: false,
        default_status_id: statusIds.Active,
      },
      p_statuses: _buildSeedStatuses({ workspaceId, conceptId, statusIds }),
      p_attributes: attributes.map((attribute) => {
        return _buildSeedAttributeRow({ workspaceId, conceptId, attribute });
      }),
      p_dataset_column_mappings: attributes.map((attribute) => {
        return _buildSeedMappingRow({ workspaceId, datasetId, attribute });
      }),
      p_manual_entry_mappings: [],
    })
    .throwOnError();
  await _insertSeedRecords({
    supabaseAdminClient,
    workspaceId,
    conceptId,
    statusId: statusIds.Active,
    recordKeys: options.recordKeys,
  });
  return { conceptId, statusIdsByName: statusIds };
}
