import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";

/**
 * Throws when any of the tag ids is not a tag of the workspace. An empty list
 * needs no lookup and always passes.
 */
export async function assertValidWorkspaceTags({
  supabaseClient,
  workspaceId,
  tagIds,
}: {
  supabaseClient: AvaSupabaseClient;
  workspaceId: string;
  tagIds: readonly string[];
}): Promise<void> {
  if (tagIds.length === 0) {
    return;
  }
  const { data: tagRows } = await supabaseClient
    .from("user_groups")
    .select("id")
    .eq("workspace_id", workspaceId)
    .in("id", [...tagIds])
    .throwOnError();
  if (!tagRows || tagRows.length !== tagIds.length) {
    throw new Error("One or more tags are invalid for this workspace.");
  }
}

/**
 * Throws when the user already belongs to the workspace. A missing user id,
 * such as an email with no account yet, is never a member.
 */
export async function assertUserNotMember({
  supabaseClient,
  workspaceId,
  userId,
}: {
  supabaseClient: AvaSupabaseClient;
  workspaceId: string;
  userId: string | null;
}): Promise<void> {
  if (!userId) {
    return;
  }
  const { data: workspaceMembers } = await supabaseClient
    .from("user_profiles")
    .select("user_id")
    .eq("user_id", userId)
    .eq("workspace_id", workspaceId);
  if (workspaceMembers && workspaceMembers.length > 0) {
    throw new Error("This user is already a member of the workspace.");
  }
}
