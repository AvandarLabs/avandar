import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

async function _lookupOwnerProfile(options: {
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
}): Promise<{ id: string; user_id: string }> {
  const { data: workspaceRow, error: workspaceError } =
    await options.supabaseAdminClient
      .from("workspaces")
      .select("owner_id")
      .eq("id", options.workspaceId)
      .single();

  if (workspaceError || !workspaceRow?.owner_id) {
    throw new Error(
      `[e2e] workspace owner missing: ${workspaceError?.message ?? ""}`,
    );
  }

  const { data: ownerProfile, error: profileError } =
    await options.supabaseAdminClient
      .from("user_profiles")
      .select("id, user_id")
      .eq("workspace_id", options.workspaceId)
      .eq("user_id", workspaceRow.owner_id)
      .single();

  if (profileError || !ownerProfile) {
    throw new Error(
      `[e2e] owner profile missing: ${profileError?.message ?? ""}`,
    );
  }

  return ownerProfile;
}

/**
 * Creates a restricted dataset owned by the workspace owner and returns its ID
 * and name.
 * Use it, for example, to prepare restricted data for an end-to-end permissions
 * test.
 */
export async function insertE2ERestrictedDataset(options: {
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
  name: string;
}): Promise<{ id: string; name: string }> {
  const ownerProfile = await _lookupOwnerProfile({
    supabaseAdminClient: options.supabaseAdminClient,
    workspaceId: options.workspaceId,
  });

  const { data: dataset, error: datasetError } =
    await options.supabaseAdminClient
      .from("datasets")
      .insert({
        workspace_id: options.workspaceId,
        owner_id: ownerProfile.user_id,
        owner_profile_id: ownerProfile.id,
        name: options.name,
        is_restricted: true,
        source_type: "csv_file",
      })
      .select("id, name")
      .single();

  if (datasetError || !dataset) {
    throw new Error(
      `[e2e] dataset insert failed: ${datasetError?.message ?? ""}`,
    );
  }

  return dataset;
}
