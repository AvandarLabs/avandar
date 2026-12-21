import { assertIsNonNullish, isString } from "@avandar/utils";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

/** Minimal Dataset-shaped descriptor persisted on seeded E2E map layers. */
export type SeededMapDataset = Readonly<{
  __type: "Dataset";
  id: string;
  name: string;
  workspaceId: string;
  ownerId: string;
  ownerProfileId: string;
}>;

async function _getDatasetOwner(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    ownerEmail: string;
  }>,
): Promise<{ ownerId: string; ownerProfileId: string }> {
  const { admin, workspaceId, ownerEmail } = options;
  const { data: ownerId, error: ownerError } = await admin.rpc(
    "util__get_user_id_by_email",
    { p_email: ownerEmail },
  );
  if (ownerError || !isString(ownerId)) {
    throw new Error(
      `[e2e] owner missing for "${ownerEmail}": ${ownerError?.message ?? "no id returned"}`,
    );
  }
  const { data: profile, error: profileError } = await admin
    .from("user_profiles")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", ownerId)
    .maybeSingle();
  if (profileError) {
    throw new Error(`[e2e] profile lookup failed: ${profileError.message}`);
  }
  assertIsNonNullish(
    profile,
    `[e2e] missing user_profile for ${ownerId} in ${workspaceId}`,
  );
  return { ownerId, ownerProfileId: profile.id };
}

/**
 * Seeds a minimal workspace dataset owned by `ownerEmail` before the UI loads
 * so map chat E2Es can attach a real readable source dataset to seeded maps.
 */
export async function seedDatasetForMap(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    ownerEmail: string;
    name: string;
  }>,
): Promise<SeededMapDataset> {
  const { admin, workspaceId, ownerEmail, name } = options;
  const owner = await _getDatasetOwner({ admin, workspaceId, ownerEmail });
  const { data: inserted, error: insertError } = await admin
    .from("datasets")
    .insert({
      workspace_id: workspaceId,
      owner_id: owner.ownerId,
      owner_profile_id: owner.ownerProfileId,
      name,
      source_type: "csv_file",
    })
    .select("id")
    .single();
  if (insertError) {
    throw new Error(`[e2e] dataset insert failed: ${insertError.message}`);
  }
  assertIsNonNullish(inserted, "[e2e] dataset insert returned no row");
  return {
    __type: "Dataset",
    id: inserted.id,
    name,
    workspaceId,
    ownerId: owner.ownerId,
    ownerProfileId: owner.ownerProfileId,
  };
}
