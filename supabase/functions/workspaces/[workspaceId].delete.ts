import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import { FORBIDDEN } from "@sbfn/_shared/httpCodes.ts";
import { POST } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { PolarClient } from "@sbfn/_shared/PolarClient/PolarClient.ts";
import { z } from "zod";
import { Subscription } from "$/models/Subscription/Subscription.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";

const STORAGE_PAGE_SIZE = 100;

/**
 * Buckets holding published dashboard snapshots.
 *
 * These are NOT reachable from the `workspaces` bucket sweep below. A snapshot
 * object is named `dashboards/<dashboardId>/...`, with no workspace segment
 * anywhere in the path, so nothing under the `<workspaceId>` prefix ever
 * matches one.
 */
const DASHBOARD_SNAPSHOT_BUCKETS = ["published", "published-private"] as const;

async function _revokeAndDeleteSubscription({
  supabaseAdminClient,
  workspaceId,
}: {
  supabaseAdminClient: AvaSupabaseClient;
  workspaceId: string;
}): Promise<void> {
  // subscriptions has ON DELETE RESTRICT, so it must be removed before the
  // workspace row. Revoke any live Polar subscription first to stop billing,
  // then delete the DB row.
  const { data: subscription } = await supabaseAdminClient
    .from("subscriptions")
    .select("*")
    .eq("workspace_id", workspaceId)
    .maybeSingle()
    .throwOnError();
  if (subscription === null) {
    return;
  }
  const subscriptionRead = Subscription.fromDbRowToRead(subscription);
  if (subscriptionRead.polarSubscriptionId !== undefined) {
    try {
      await PolarClient.revokeSubscription({
        subscriptionId: subscriptionRead.polarSubscriptionId,
      });
    } catch (error) {
      // Best-effort: log the Polar subscription id first before deleting the
      // row so support still knows which Polar subscription needs revoking.
      console.error(
        "Workspace deletion: Polar subscription revocation failed",
        {
          workspaceId,
          polarSubscriptionId: subscriptionRead.polarSubscriptionId,
          error,
        },
      );
    }
  }
  await supabaseAdminClient
    .from("subscriptions")
    .delete()
    .eq("id", subscription.id)
    .throwOnError();
}

/**
 * Every file path under `prefix`, descending into subfolders and paginating
 * each level. `storage.list()` defaults to `limit: 100` and is non-recursive,
 * so without this a workspace with more than 100 entries at any level would
 * silently leave the rest behind.
 */
async function _listStorageFilePaths(options: {
  supabaseAdminClient: AvaSupabaseClient;
  bucket: string;
  prefix: string;
}): Promise<string[]> {
  const { supabaseAdminClient, bucket, prefix } = options;
  const entries = [];

  // Sequential because each page depends on the previous offset.
  for (let offset = 0; ; offset += STORAGE_PAGE_SIZE) {
    const { data: page } = await supabaseAdminClient.storage
      .from(bucket)
      .list(prefix, { limit: STORAGE_PAGE_SIZE, offset });
    if (!page || page.length === 0) {
      break;
    }
    entries.push(...page);
    if (page.length < STORAGE_PAGE_SIZE) {
      break;
    }
  }

  // Supabase returns id === null for folders, a string for files.
  const paths = await Promise.all(
    entries.map((entry) => {
      return entry.id === null
        ? _listStorageFilePaths({
            supabaseAdminClient,
            bucket,
            prefix: `${prefix}/${entry.name}`,
          })
        : Promise.resolve([`${prefix}/${entry.name}`]);
    }),
  );
  return paths.flat();
}

async function _purgeWorkspaceStorage({
  supabaseAdminClient,
  workspaceId,
}: {
  supabaseAdminClient: AvaSupabaseClient;
  workspaceId: string;
}): Promise<void> {
  try {
    const filePaths = await _listStorageFilePaths({
      supabaseAdminClient,
      bucket: "workspaces",
      prefix: workspaceId,
    });
    if (filePaths.length > 0) {
      await supabaseAdminClient.storage.from("workspaces").remove(filePaths);
    }
  } catch (error) {
    console.error("Workspace deletion: storage cleanup failed", {
      workspaceId,
      error,
    });
  }
}

async function _purgeDashboardSnapshots({
  supabaseAdminClient,
  workspaceId,
}: {
  supabaseAdminClient: AvaSupabaseClient;
  workspaceId: string;
}): Promise<void> {
  // Published dashboard snapshots must be removed BEFORE the workspace row is
  // deleted because cascading deletes drop `dashboards`, after which storage
  // policies can no longer map snapshot paths to their workspace.
  try {
    const { data: dashboards } = await supabaseAdminClient
      .from("dashboards")
      .select("id")
      .eq("workspace_id", workspaceId)
      .throwOnError();
    const snapshotPaths = (
      await Promise.all(
        (dashboards ?? []).flatMap((dashboard) => {
          return DASHBOARD_SNAPSHOT_BUCKETS.map(async (bucket) => {
            return {
              bucket,
              paths: await _listStorageFilePaths({
                supabaseAdminClient,
                bucket,
                prefix: `dashboards/${dashboard.id}`,
              }),
            };
          });
        }),
      )
    ).filter((entry) => {
      return entry.paths.length > 0;
    });
    await Promise.all(
      snapshotPaths.map((entry) => {
        return supabaseAdminClient.storage
          .from(entry.bucket)
          .remove(entry.paths);
      }),
    );
  } catch (error) {
    console.error("Workspace deletion: snapshot cleanup failed", {
      workspaceId,
      error,
    });
  }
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

    await _revokeAndDeleteSubscription({ supabaseAdminClient, workspaceId });
    await _purgeWorkspaceStorage({ supabaseAdminClient, workspaceId });
    await _purgeDashboardSnapshots({ supabaseAdminClient, workspaceId });

    // ON DELETE CASCADE propagates deletion to workspace-scoped tables.
    await supabaseAdminClient
      .from("workspaces")
      .delete()
      .eq("id", workspaceId)
      .throwOnError();

    return { deleted: true as const };
  },
);
