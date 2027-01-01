import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import { FORBIDDEN } from "@sbfn/_shared/httpCodes.ts";
import { POST } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { PolarClient } from "@sbfn/_shared/PolarClient/PolarClient.ts";
import { z } from "zod";
import { WorkspaceDeletion } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";
import type {
  WorkspaceCleanupFailure,
  WorkspaceCleanupStep,
} from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";

/** The log line for each cleanup step that fails. */
const CLEANUP_FAILURE_MESSAGES = {
  polarRevoke: "Workspace deletion: Polar subscription revocation failed",
  workspaceFiles: "Workspace deletion: storage cleanup failed",
  dataPageSnapshots: "Workspace deletion: snapshot cleanup failed",
  dataPagePictures: "Workspace deletion: data page picture cleanup failed",
} as const satisfies Record<WorkspaceCleanupStep, string>;

/**
 * Logs a failed cleanup step and lets the deletion go on. The Polar
 * subscription id is logged so support can finish a failed revoke by hand.
 */
function _logCleanupFailure(failure: WorkspaceCleanupFailure): void {
  console.error(CLEANUP_FAILURE_MESSAGES[failure.step], {
    workspaceId: failure.workspaceId,
    polarSubscriptionId: failure.polarSubscriptionId,
    error: failure.error,
  });
}

/**
 * Permanently deletes a workspace and all of its contents.
 * Only callable by the workspace owner.
 * Revokes any active Polar subscription before deleting.
 */
export const DeleteWorkspace = POST({
  path: "/:workspaceId/delete",
  schema: { workspaceId: z.uuid() },
}).action(
  async ({
    pathParams: { workspaceId },
    supabaseClient,
    supabaseAdminClient,
    user,
  }) => {
    // Verify the caller is the workspace owner using RLS-scoped supabaseClient.
    const { data: workspace } = await supabaseClient
      .from("workspaces")
      .select("id, owner_id")
      .eq("id", workspaceId)
      .single()
      .throwOnError();
    if (workspace.owner_id !== user.id) {
      throw new AvaHTTPError(
        "Only the workspace owner can delete a workspace.",
        FORBIDDEN,
      );
    }

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient,
      workspaceId,
      revokePolarSubscription: async (polarSubscriptionId) => {
        await PolarClient.revokeSubscription({
          subscriptionId: polarSubscriptionId,
        });
      },
      onCleanupFailure: _logCleanupFailure,
    });

    return { deleted: true as const };
  },
);
