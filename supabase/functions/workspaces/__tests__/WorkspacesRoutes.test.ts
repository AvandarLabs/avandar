import {
  acceptInvite,
  getSentWrites,
  USER_ID,
} from "@sbfn/workspaces/__tests__/WorkspacesRoutes.fixtures.ts";
import { describe, expect, it, vi } from "vitest";

// These modules read the Deno runtime or reach other services when loaded.
vi.mock("@sbfn/_shared/MiniServer/MiniServer.ts", async () => {
  const { makeMiniServerStandIn } =
    await import("@sbfn/workspaces/__tests__/WorkspacesRoutes.fixtures.ts");
  return makeMiniServerStandIn();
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

const VIEWER_OVERRIDE = { app: "data_pages", role: "viewer" };

describe("WorkspacesRoutes /invites/:inviteId/accept", () => {
  it("saves nothing when the base roles fail to load", async () => {
    const { result, sent } = await acceptInvite({
      routes: WorkspacesRoutes,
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
    const { result, sent } = await acceptInvite({
      routes: WorkspacesRoutes,
      roleOverrides: [],
      omitRoleGroupId: true,
    });

    await expect(result).rejects.toThrow("missing role_group_id");
    expect(getSentWrites(sent)).toEqual([]);
  });

  it("accepts the invite and saves the membership, profile, and tags", async () => {
    const { result, sent } = await acceptInvite({
      routes: WorkspacesRoutes,
      roleOverrides: [],
    });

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
