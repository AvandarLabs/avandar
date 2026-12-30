import {
  createRecordingSupabaseClient,
  getSentWrites,
} from "@sbfn/workspaces/__tests__/WorkspacesRoutes.fixtures.ts";
import {
  makeRoleGroupIdFromAcceptedInvite,
  WorkspaceInviteRoleOverrideSchema,
} from "@sbfn/workspaces/makeRoleGroupIdFromAcceptedInvite/makeRoleGroupIdFromAcceptedInvite.ts";
import { describe, expect, it } from "vitest";

/** Runs the function for an invite whose base group grants admin everywhere. */
function _makeRoleGroupId(roleOverrides: unknown) {
  const { client, sent } = createRecordingSupabaseClient({
    "GET role_group_app_roles": {
      body: ["data_pages", "gis", "case_records"].map((app) => {
        return { app, role: "admin" };
      }),
    },
    "HEAD role_groups": { headers: { "Content-Range": "*/0" } },
    "GET role_groups": { body: [] },
    "POST role_groups": { status: 201, body: { id: "custom-group" } },
    "POST role_group_app_roles": { status: 201 },
  });
  const roleGroupId = makeRoleGroupIdFromAcceptedInvite({
    supabaseAdminClient: client,
    workspaceId: "workspace-1",
    invite: { role_group_id: "base-group", role_overrides: roleOverrides },
  });
  return { roleGroupId, sent };
}

describe("makeRoleGroupIdFromAcceptedInvite", () => {
  it.each([
    {
      problem: "an app name that is not one of the apps",
      roleOverrides: [{ app: "dashboards", role: "viewer" }],
      path: ["role_overrides", 0, "app"],
    },
    {
      problem: "a value that is not a list",
      roleOverrides: { app: "data_pages", role: "viewer" },
      path: ["role_overrides"],
    },
    {
      problem: "an entry that is not an object",
      roleOverrides: ["data_pages"],
      path: ["role_overrides", 0],
    },
    {
      problem: "an unknown role",
      roleOverrides: [{ app: "data_pages", role: "owner" }],
      path: ["role_overrides", 0, "role"],
    },
    {
      problem: "one bad entry after a valid one",
      roleOverrides: [
        { app: "data_pages", role: "viewer" },
        { app: "nope", role: "admin" },
      ],
      path: ["role_overrides", 1, "app"],
    },
  ])("rejects $problem and saves nothing", async ({ roleOverrides, path }) => {
    const { roleGroupId, sent } = _makeRoleGroupId(roleOverrides);

    await expect(roleGroupId).rejects.toMatchObject({ issues: [{ path }] });
    expect(getSentWrites(sent)).toEqual([]);
  });

  it.each([
    { overrides: "an empty list", roleOverrides: [] },
    {
      overrides: "overrides that match the base roles",
      roleOverrides: [{ app: "data_pages", role: "admin" }],
    },
  ])(
    "keeps the base group and saves nothing for $overrides",
    async ({ roleOverrides }) => {
      const { roleGroupId, sent } = _makeRoleGroupId(roleOverrides);

      await expect(roleGroupId).resolves.toBe("base-group");
      expect(getSentWrites(sent)).toEqual([]);
    },
  );

  it.each([
    {
      overrides: "one override",
      roleOverrides: [{ app: "data_pages", role: "viewer" }],
      expectedRoles: { data_pages: "viewer" },
    },
    {
      overrides: "two overrides",
      roleOverrides: [
        { app: "gis", role: "editor" },
        { app: "case_records", role: "viewer" },
      ],
      expectedRoles: { gis: "editor", case_records: "viewer" },
    },
  ])(
    "saves a custom group that applies $overrides",
    async ({ roleOverrides, expectedRoles }) => {
      const { roleGroupId, sent } = _makeRoleGroupId(roleOverrides);

      await expect(roleGroupId).resolves.toBe("custom-group");
      const savedRoles = getSentWrites(sent).find((request) => {
        return request.target === "role_group_app_roles";
      })?.body;
      expect(savedRoles).toEqual(
        expect.arrayContaining(
          Object.entries(expectedRoles).map(([app, role]) => {
            return { role_group_id: "custom-group", app, role };
          }),
        ),
      );
    },
  );
});

describe("WorkspaceInviteRoleOverrideSchema", () => {
  it("accepts GIS role overrides", () => {
    expect(
      WorkspaceInviteRoleOverrideSchema.safeParse({
        app: "gis",
        role: "editor",
      }).success,
    ).toBe(true);
  });

  it("accepts role overrides for both case apps", () => {
    expect(
      WorkspaceInviteRoleOverrideSchema.safeParse({
        app: "case_types",
        role: "editor",
      }).success,
    ).toBe(true);
    expect(
      WorkspaceInviteRoleOverrideSchema.safeParse({
        app: "case_records",
        role: "admin",
      }).success,
    ).toBe(true);
  });
});
