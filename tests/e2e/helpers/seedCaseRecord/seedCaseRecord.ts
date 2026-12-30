import { randomUUID } from "node:crypto";
import { isString, noop } from "@avandar/utils";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

/** A case type with one record, seeded so a test can open a record page. */
export type SeededCaseRecord = {
  conceptId: string;
  individualId: string;
};

async function _lookupOwnerIdByEmail(options: {
  admin: AvaSupabaseDBClient;
  ownerEmail: string;
}): Promise<string> {
  const { data: ownerId, error: ownerError } = await options.admin.rpc(
    "util__get_user_id_by_email",
    { p_email: options.ownerEmail },
  );
  if (ownerError || !isString(ownerId)) {
    throw new Error(
      `Could not find the e2e owner ${options.ownerEmail}: ` +
        `${ownerError?.message ?? "no id returned"}`,
    );
  }
  return ownerId;
}

type CreateSeedCaseTypeOptions = {
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
  ownerId: string;
  caseTypeName: string;
  conceptId: string;
};

async function _createSeedCaseTypeWithOpenStatus(
  options: CreateSeedCaseTypeOptions,
): Promise<{ statusId: string }> {
  // A case type and its default status reference each other, so they are
  // created together in one transaction.
  const statusId = randomUUID();
  await options.supabaseAdminClient
    .rpc("rpc_concepts__create", {
      p_concept: {
        id: options.conceptId,
        owner_id: options.ownerId,
        workspace_id: options.workspaceId,
        name: options.caseTypeName,
        description: null,
        allow_manual_creation: true,
        default_status_id: statusId,
      },
      p_statuses: [
        {
          id: statusId,
          name: "Open",
          description: null,
          color: "#40c057",
          position: 0,
        },
      ],
      p_attributes: [],
      p_dataset_column_mappings: [],
      p_manual_entry_mappings: [],
    })
    .throwOnError();
  return { statusId };
}

type SeedCaseRecordOptions = {
  admin: AvaSupabaseDBClient;
  workspaceId: string;
  ownerEmail: string;
  caseTypeName: string;
  recordName: string;
};

/**
 * Inserts a case type and one record. This is pre-test setup: creating a
 * case type through the UI is covered by its own specs and is slow.
 */
export async function seedCaseRecord(
  options: SeedCaseRecordOptions,
): Promise<SeededCaseRecord> {
  const { admin, workspaceId, ownerEmail, caseTypeName, recordName } = options;
  const ownerId = await _lookupOwnerIdByEmail({ admin, ownerEmail });
  const conceptId = randomUUID();
  try {
    const { statusId } = await _createSeedCaseTypeWithOpenStatus({
      supabaseAdminClient: admin,
      workspaceId,
      ownerId,
      caseTypeName,
      conceptId,
    });
    const { data: individual } = await admin
      .from("individuals")
      .insert({
        workspace_id: workspaceId,
        concept_id: conceptId,
        external_id: `e2e-${Date.now()}`,
        name: recordName,
        status_id: statusId,
      })
      .select("id")
      .single()
      .throwOnError();
    return { conceptId, individualId: individual.id };
  } catch (error) {
    await deleteSeededCaseRecord({ admin, conceptId }).catch(noop);
    throw error;
  }
}

/**
 * Removes a seeded case type. Its records cascade, and their comments,
 * reactions, revisions, and activity cascade with them.
 */
export async function deleteSeededCaseRecord(options: {
  admin: AvaSupabaseDBClient;
  conceptId: string | undefined;
}): Promise<void> {
  if (!options.conceptId) {
    return;
  }
  await options.admin
    .from("concepts")
    .delete()
    .eq("id", options.conceptId)
    .throwOnError();
}
