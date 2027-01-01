import { createWebLogger } from "@avandar/logger";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Permissions } from "$/models/Permissions/Permissions";
import { MemberAccessConflictError } from "@/clients/permissions/MemberAccessConflictError";
import { MemberAccessPermissionError } from "@/clients/permissions/MemberAccessPermissionError";
import { saveMemberWorkspaceRoles } from "@/clients/permissions/PermissionsClientOperations";
import {
  ADMIN_ID,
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
import type { User } from "$/models/User/User";

type SaveParams = Parameters<typeof saveMemberWorkspaceRoles>[1];

const { GlobalEditor, GlobalViewer, EmptyMatrix } =
  Permissions.RolesMatrix.Builtins;

async function _save(options: Partial<SaveParams>): Promise<void> {
  await saveMemberWorkspaceRoles(
    { dbClient, baseLogger: createWebLogger().setEnabled(false) },
    {
      workspaceId: WORKSPACE_ID,
      userId: MEMBER_ID,
      savedByUserId: database.signedInUserId,
      targetMatrix: GlobalViewer,
      userGroupIds: ["north", "south"],
      ...options,
    },
  );
}

/** Removes the member before the first group is added, then fails the next. */
function _removeMemberThenFailSecondGroup(): void {
  database.interruptions["POST user_group_memberships"] = () => {
    removeMember();
    database.interruptions["POST user_group_memberships"] = () => {
      return Response.json({ message: "Server error" }, { status: 500 });
    };
    return undefined;
  };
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
    expect(getGroupEntry("north")).toBeUndefined();
    expect(getGroupEntry("west")).toBeUndefined();

    await _save(changes);
    expect(getMembership()?.role_group_id).toBe("editors");
    expect(getGroupEntry("south")).toEqual(keptEntry);
    expect(getGroupEntry("west")).toBeDefined();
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

  it("adds a group for admins who lower their own role", async () => {
    await _save({
      userId: ADMIN_ID,
      targetMatrix: GlobalViewer,
      userGroupIds: ["west"],
    });
    expect(getMembership(ADMIN_ID)?.role_group_id).toBe("viewers");
    expect(getGroupEntry("west", ADMIN_ID)).toBeDefined();
  });

  it("succeeds without a write when admins who lowered their own role save again", async () => {
    const changes = { userId: ADMIN_ID, userGroupIds: ["west"] };
    await _save(changes);
    const before = structuredClone(database.tables);
    await expect(_save(changes)).resolves.toBeUndefined();
    expect(database.tables).toEqual(before);
  });
});

describe("a save of a member's role and groups that cannot complete", () => {
  it.each([
    ["is not a settings admin", "editors"],
    ["has no role", null],
  ])("writes nothing when the person saving %s", async (_reason, roleGroup) => {
    storeMembership(roleGroup, ADMIN_ID);
    const before = structuredClone(database.tables);
    await expect(
      _save({ targetMatrix: GlobalEditor, userGroupIds: ["north", "west"] }),
    ).rejects.toBeInstanceOf(MemberAccessPermissionError);
    expect(database.tables).toEqual(before);
  });

  it("names the missing permission when the person saving left the workspace", async () => {
    database.signedInUserId = "someone-else" as User.Id;
    // Someone who left the workspace sees none of its members.
    removeMember();
    await expect(_save({})).rejects.toBeInstanceOf(MemberAccessPermissionError);
  });

  it("fails as a conflict when a chosen group was deleted", async () => {
    database.tables.user_groups = database.tables.user_groups!.filter((row) => {
      return row.id !== "west";
    });
    await expect(
      _save({ userGroupIds: ["north", "south", "west"] }),
    ).rejects.toBeInstanceOf(MemberAccessConflictError);
  });

  it.each([
    [
      "the role",
      "PATCH workspace_memberships",
      { targetMatrix: GlobalEditor },
    ],
    [
      "a removed group",
      "DELETE user_group_memberships",
      { userGroupIds: ["north"] },
    ],
    [
      "an added group",
      "POST user_group_memberships",
      { userGroupIds: ["north", "south", "west"] },
    ],
  ] as const)(
    "fails as a conflict when the person saving loses permission before %s is saved",
    async (_part, write, changes) => {
      database.interruptions[write] = () => {
        storeMembership("viewers", ADMIN_ID);
        return undefined;
      };
      await expect(_save(changes)).rejects.toBeInstanceOf(
        MemberAccessConflictError,
      );
    },
  );

  it("fails as a conflict when the chosen role group is deleted before the role is saved", async () => {
    database.interruptions["PATCH workspace_memberships"] = () => {
      database.tables.role_groups = database.tables.role_groups!.filter(
        (row) => {
          return row.id !== "editors";
        },
      );
      return undefined;
    };
    await expect(
      _save({ targetMatrix: GlobalEditor }),
    ).rejects.toBeInstanceOf(MemberAccessConflictError);
  });

  it("fails as a conflict when the rights of the role group change during the save", async () => {
    database.interruptions["PATCH workspace_memberships"] = () => {
      storeRoleGroup("editors", EmptyMatrix);
      return undefined;
    };
    await expect(
      _save({ targetMatrix: GlobalEditor }),
    ).rejects.toBeInstanceOf(MemberAccessConflictError);
  });

  it("leaves no group entry when the member is removed during the save", async () => {
    database.interruptions["POST user_group_memberships"] = () => {
      removeMember();
      return undefined;
    };
    await expect(
      _save({ userGroupIds: ["north", "south", "west"] }),
    ).rejects.toBeInstanceOf(MemberAccessConflictError);
    expect(getGroupEntry("west")).toBeUndefined();
    expect(getGroupEntry("elsewhere")).toBeDefined();
  });

  it("leaves no group entry when the member is removed and a later group fails", async () => {
    _removeMemberThenFailSecondGroup();
    await expect(
      _save({ userGroupIds: ["north", "south", "west", "east"] }),
    ).rejects.toThrow("Server error");
    expect(getGroupEntry("west")).toBeUndefined();
    expect(getGroupEntry("elsewhere")).toBeDefined();
  });

  it("fails with the error of the save when clearing the groups fails too", async () => {
    _removeMemberThenFailSecondGroup();
    const onClear = vi.fn(() => {
      return Response.json({ message: "Clearing failed" }, { status: 500 });
    });
    database.interruptions["DELETE user_group_memberships"] = onClear;
    await expect(
      _save({ userGroupIds: ["north", "south", "west", "east"] }),
    ).rejects.toThrow("Server error");
    expect(onClear).toHaveBeenCalledOnce();
  });
});
