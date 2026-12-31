import {
  createRecordingSupabaseClient,
  getSentWrites,
} from "@sbfn/workspaces/__tests__/WorkspacesRoutes.fixtures.ts";
import { makeRoleGroupIdFromAcceptedInvite } from "@sbfn/workspaces/makeRoleGroupIdFromAcceptedInvite/makeRoleGroupIdFromAcceptedInvite.ts";
import { describe, expect, it } from "vitest";

describe("makeRoleGroupIdFromAcceptedInvite", () => {
  it("rejects an override with an old app name and saves nothing", async () => {
    const { client, sent } = createRecordingSupabaseClient({
      "GET role_group_app_roles": {
        body: [{ app: "data_pages", role: "admin" }],
      },
    });

    const roleGroupId = makeRoleGroupIdFromAcceptedInvite({
      supabaseAdminClient: client,
      workspaceId: "workspace-1",
      invite: {
        role_group_id: "base-group",
        role_overrides: [{ app: "dashboards", role: "viewer" }],
      },
    });

    await expect(roleGroupId).rejects.toMatchObject({
      issues: [{ path: ["role_overrides", 0, "app"] }],
    });
    expect(getSentWrites(sent)).toEqual([]);
  });
});
