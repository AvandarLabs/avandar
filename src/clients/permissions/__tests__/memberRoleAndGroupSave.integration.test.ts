import { createWebLogger } from "@avandar/logger";
import { PostgrestError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { Permissions } from "$/models/Permissions/Permissions";
import { saveMemberWorkspaceRoles } from "@/clients/permissions/PermissionsClientOperations";
import {
  database,
  dbClient,
  getGroupEntry,
  getMembership,
  makeTimestamp,
  MEMBER_ID,
  removeMember,
  resetDatabase,
  storeMembership,
  storeRoleGroup,
  WORKSPACE_ID,
} from "./memberRoleAndGroupSave.fixtures";

type SaveParams = Parameters<typeof saveMemberWorkspaceRoles>[1];

const { GlobalEditor, GlobalViewer, EmptyMatrix } =
  Permissions.RolesMatrix.Builtins;

async function _save(options: Partial<SaveParams>): Promise<void> {
  await saveMemberWorkspaceRoles(
    { dbClient, baseLogger: createWebLogger().setEnabled(false) },
    {
      workspaceId: WORKSPACE_ID,
      userId: MEMBER_ID,
      membershipId: `membership-${options.userId ?? MEMBER_ID}`,
      targetMatrix: GlobalViewer,
      userGroupIds: ["north", "south"],
      ...options,
    },
  );
}

beforeEach(resetDatabase);

describe("saving a member's role and groups", () => {
  it("leaves every stored entry as it was when nothing changed", async () => {
    const before = structuredClone(database.tables);
    await _save({});
    expect(database.tables).toEqual(before);
  });

  it("leaves the other entries as they were when a group is added", async () => {
    const before = structuredClone(database.tables);
    await _save({ userGroupIds: ["north", "south", "west"] });
    expect(database.tables).toEqual({
      ...before,
      user_group_memberships: [
        ...before.user_group_memberships!,
        expect.objectContaining({ user_group_id: "west", user_id: MEMBER_ID }),
      ],
    });
  });

  it("removes only the entry of a group that was taken away", async () => {
    const before = structuredClone(database.tables);
    await _save({ userGroupIds: ["south"] });
    expect(database.tables).toEqual({
      ...before,
      user_group_memberships: before.user_group_memberships!.filter(
        ({ id }) => {
          return id !== `north-${MEMBER_ID}`;
        },
      ),
    });
  });

  it("removes every group of this workspace when none is chosen", async () => {
    await _save({ userGroupIds: [] });
    expect(
      database.tables.user_group_memberships!.map(({ id }) => {
        return id;
      }),
    ).toEqual([`elsewhere-${MEMBER_ID}`, "north-someone-else"]);
  });

  it("makes a new entry for a group that is removed and added again", async () => {
    const before = getGroupEntry("north");
    await _save({ userGroupIds: ["south"] });
    await _save({ userGroupIds: ["north", "south"] });
    const after = getGroupEntry("north");
    expect(after).toBeDefined();
    expect(after?.created_at).not.toBe(before?.created_at);
  });

  it("adds the other groups when someone else adds one at the same time", async () => {
    const theirEntry = {
      id: "theirs",
      user_group_id: "west",
      user_id: MEMBER_ID,
      created_at: makeTimestamp(),
    };
    database.interruptions["POST user_group_memberships"] = () => {
      database.tables.user_group_memberships!.push(theirEntry);
      return undefined;
    };
    await _save({ userGroupIds: ["north", "south", "west", "east"] });
    expect(getGroupEntry("west")).toEqual(theirEntry);
    expect(getGroupEntry("east")).toBeDefined();
  });

  it("writes only what is missing when a failed save is tried again", async () => {
    const changes = {
      targetMatrix: GlobalEditor,
      userGroupIds: ["south", "west"],
    };
    const keptEntry = getGroupEntry("south");
    database.interruptions["POST user_group_memberships"] = () => {
      return Response.json({ message: "Server error" }, { status: 500 });
    };
    await expect(_save(changes)).rejects.toThrow("Server error");
    const membershipAfterFailure = getMembership();
    expect(membershipAfterFailure?.role_group_id).toBe("editors");
    expect(getGroupEntry("west")).toBeUndefined();

    await _save(changes);
    expect(getMembership()).toEqual(membershipAfterFailure);
    expect(getGroupEntry("south")).toEqual(keptEntry);
    expect(getGroupEntry("north")).toBeUndefined();
    expect(getGroupEntry("west")).toBeDefined();
  });

  it("fails with the database client's own error when a group is refused", async () => {
    database.interruptions["POST user_group_memberships"] = () => {
      return Response.json(
        { code: "42501", message: "permission denied" },
        { status: 403 },
      );
    };
    const saving = _save({ userGroupIds: ["north", "south", "west"] });
    await expect(saving).rejects.toBeInstanceOf(PostgrestError);
    await expect(saving).rejects.toMatchObject({ code: "42501" });
  });

  it("writes nothing for a person who is no longer a member", async () => {
    removeMember();
    const before = structuredClone(database.tables);
    await expect(
      _save({
        targetMatrix: GlobalEditor,
        userGroupIds: ["north", "west"],
      }),
    ).rejects.toThrow("Workspace membership not found.");
    expect(database.tables).toEqual(before);
  });

  it("changes only the role when only the role differs", async () => {
    const before = structuredClone(database.tables);
    await _save({ targetMatrix: GlobalEditor });
    expect(getMembership()?.role_group_id).toBe("editors");
    expect(getMembership()?.updated_at).not.toBe(
      before.workspace_memberships![0]!.updated_at,
    );
    expect(database.tables.user_group_memberships).toEqual(
      before.user_group_memberships,
    );
  });

  it("stores a role for a member without one, even one with no rights", async () => {
    storeMembership(null);
    await _save({ targetMatrix: EmptyMatrix });
    expect(getMembership()?.role_group_id).toBe("nothing");
  });

  it("keeps a member's role when an equal one is listed before it", async () => {
    storeMembership("viewers-too");
    const before = getMembership();
    await _save({});
    expect(getMembership()).toEqual(before);
  });

  it("moves the member when the rights of their role group have changed", async () => {
    storeRoleGroup("viewers", GlobalEditor);
    await _save({ targetMatrix: GlobalViewer });
    expect(getMembership()?.role_group_id).toBe("viewers-too");
  });

  it("chooses a role group by the rights that it has now", async () => {
    storeRoleGroup("nothing", GlobalEditor);
    storeRoleGroup("editors", EmptyMatrix);
    await _save({ targetMatrix: GlobalEditor });
    expect(getMembership()?.role_group_id).toBe("nothing");
  });
});
