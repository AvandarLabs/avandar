import {
  createRecordingSupabaseClient,
  getSentWrites,
} from "@sbfn/workspaces/__tests__/WorkspacesRoutes.fixtures.ts";
import { describe, expect, it, vi } from "vitest";
import type { CannedResponse } from "@sbfn/workspaces/__tests__/WorkspacesRoutes.fixtures.ts";

// These modules read the Deno runtime or reach other services when loaded.
vi.mock("@sbfn/_shared/MiniServer/MiniServer.ts", () => {
  const route = () => {
    const handler = {
      action: (action: unknown) => {
        return { state: { action } };
      },
      bodySchema: () => {
        return handler;
      },
      querySchema: () => {
        return handler;
      },
    };
    return handler;
  };
  return {
    defineRoutes: (functionName: string, routes: Record<string, unknown>) => {
      return { [functionName]: routes };
    },
    GET: route,
    POST: route,
  };
});
vi.mock("@sbfn/workspaces/[workspaceId].delete.ts", () => {
  return { DeleteWorkspace: {} };
});
vi.mock("@sbfn/subscriptions/services/hasSubscriptionPermission.ts", () => {
  return { hasSubscriptionPermission: vi.fn() };
});
vi.mock("$/EmailClient/EmailClient.tsx", () => {
  return { EmailClient: {} };
});

const { WorkspacesRoutes } =
  await import("@sbfn/workspaces/WorkspacesRoutes.ts");

const USER_ID = "00000000-0000-4000-8000-000000000001";
const VIEWER_OVERRIDE = { app: "data_pages", role: "viewer" };

/**
 * Runs the accept action against a pending invite whose base group grants
 * admin on data pages.
 */
async function _acceptInvite(
  options: Readonly<{
    roleOverrides: unknown;
    roleGroupId?: string | null;
    responses?: Record<string, CannedResponse>;
  }>,
) {
  const { roleOverrides, roleGroupId = "base-group", responses } = options;
  const { client, sent } = createRecordingSupabaseClient({
    "GET workspaces": { body: { id: "workspace-1" } },
    [`GET /auth/v1/admin/users/${USER_ID}`]: {
      body: { id: USER_ID, email: "invitee@example.com" },
    },
    "GET workspace_invites": {
      body: [
        {
          id: "invite-1",
          invite_status: "pending",
          role_group_id: roleGroupId,
          role_overrides: roleOverrides,
          invite_user_group_ids: ["tag-1"],
        },
      ],
    },
    "GET role_group_app_roles": {
      body: [{ app: "data_pages", role: "admin" }],
    },
    "HEAD role_groups": { headers: { "Content-Range": "*/0" } },
    "GET role_groups": { body: [] },
    "POST role_groups": { status: 201, body: { id: "custom-group" } },
    "POST role_group_app_roles": { status: 201 },
    "PATCH workspace_invites": { body: { id: "invite-1" } },
    "POST workspace_memberships": { status: 201, body: { id: "member-1" } },
    "POST user_profiles": { status: 201, body: { id: "profile-1" } },
    "POST user_group_memberships": { status: 201 },
    ...responses,
  });
  const result = WorkspacesRoutes.workspaces[
    "/invites/:inviteId/accept"
  ].POST.state.action({
    pathParams: { inviteId: "invite-1" },
    body: { userId: USER_ID, workspaceSlug: "acme" },
    supabaseAdminClient: client,
  } as never) as Promise<unknown>;
  // A request that was started but not awaited still reaches the server, so
  // let it arrive before anything reads what was sent.
  await result.catch(() => {});
  await new Promise((resolve) => {
    setTimeout(resolve, 10);
  });
  return { result, sent };
}

describe("WorkspacesRoutes /invites/:inviteId/accept", () => {
  it("saves nothing when an override names an unknown app", async () => {
    const { result, sent } = await _acceptInvite({
      roleOverrides: [{ app: "dashboards", role: "viewer" }],
    });

    await expect(result).rejects.toMatchObject({
      issues: [{ path: ["role_overrides", 0, "app"] }],
    });
    expect(getSentWrites(sent)).toEqual([]);
  });

  it("saves nothing when the base roles fail to load", async () => {
    const { result, sent } = await _acceptInvite({
      roleOverrides: [VIEWER_OVERRIDE],
      responses: {
        "GET role_group_app_roles": {
          status: 500,
          body: { message: "base roles unavailable" },
        },
      },
    });

    await expect(result).rejects.toThrow("base roles unavailable");
    expect(getSentWrites(sent)).toEqual([]);
  });

  it("saves nothing when the invite has no role group", async () => {
    const { result, sent } = await _acceptInvite({
      roleOverrides: [],
      roleGroupId: null,
    });

    await expect(result).rejects.toThrow("missing role_group_id");
    expect(getSentWrites(sent)).toEqual([]);
  });

  it("accepts the invite and saves the membership, profile, and tags", async () => {
    const { result, sent } = await _acceptInvite({ roleOverrides: [] });

    await expect(result).resolves.toEqual({
      invite: { id: "invite-1" },
      membership: { id: "member-1" },
      profile: { id: "profile-1" },
    });
    expect(getSentWrites(sent)).toEqual([
      {
        method: "PATCH",
        target: "workspace_invites",
        body: { invite_status: "accepted", user_id: USER_ID },
      },
      {
        method: "POST",
        target: "workspace_memberships",
        body: {
          workspace_id: "workspace-1",
          user_id: USER_ID,
          role_group_id: "base-group",
        },
      },
      {
        method: "POST",
        target: "user_profiles",
        body: {
          workspace_id: "workspace-1",
          user_id: USER_ID,
          membership_id: "member-1",
          full_name: "invitee@example.com",
          display_name: "invitee@example.com",
        },
      },
      {
        method: "POST",
        target: "user_group_memberships",
        body: [{ user_group_id: "tag-1", user_id: USER_ID }],
      },
    ]);
  });
});
