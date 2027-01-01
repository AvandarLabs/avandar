import { createWebLogger } from "@avandar/logger";
import { PostgrestError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { Permissions } from "$/models/Permissions/Permissions";
import { saveMemberWorkspaceRoles } from "@/clients/permissions/PermissionsClientOperations";
import { SupabaseFixtures } from "@/test-utils/__tests__/SupabaseFixtures";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { RoleGroupWithMatrix } from "@/clients/permissions/createRoleGroupWithMatrixFromRow";

type Row = Record<string, unknown>;

const WORKSPACE_ID = "workspace" as Workspace.Id;
const USER_ID = "member" as User.Id;
const { GlobalEditor, GlobalViewer, EmptyMatrix } =
  Permissions.RolesMatrix.Builtins;

/** The stored rows, and a clock that stamps each write like the database. */
let tables: Record<string, Row[]>;
let clock: number;

/** Runs before the next group is stored. A response it returns is the answer. */
let beforeNextGroupInsert: (() => Response | undefined) | undefined;

function _stamp(): string {
  clock += 1;
  return new Date(clock * 1000).toISOString();
}

/** Adds the parents that a select may embed or filter by. */
function _withParents(row: Row): Row {
  const roleGroup = tables.role_groups?.find(({ id }) => {
    return id === row.role_group_id;
  });
  const userGroup = tables.user_groups?.find(({ id }) => {
    return id === row.user_group_id;
  });
  return {
    ...row,
    ...("role_group_id" in row ? { role_groups: roleGroup ?? null } : {}),
    ...("user_group_id" in row ? { user_groups: userGroup ?? null } : {}),
  };
}

function _isMatch(row: Row, [path, filter]: readonly [string, string]) {
  const value = path.split(".").reduce<unknown>((parent, key) => {
    return (parent as Row | null)?.[key];
  }, _withParents(row));
  const allowed = filter.startsWith("in.(")
    ? filter.slice("in.(".length, -1).split(",")
    : [filter.slice("eq.".length)];
  return allowed.includes(String(value));
}

/** Stores new rows, unless one repeats a person's entry for a group. */
function _insertRows(options: {
  name: string;
  rows: readonly Row[];
}): Response {
  const { name, rows } = options;
  const stored = tables[name] ?? [];
  const isDuplicate =
    name === "user_group_memberships" &&
    rows.some((row) => {
      return stored.some(({ user_group_id, user_id }) => {
        return user_group_id === row.user_group_id && user_id === row.user_id;
      });
    });
  if (isDuplicate) {
    return Response.json(
      { code: "23505", message: "duplicate key value" },
      { status: 409 },
    );
  }
  const added = rows.map((row) => {
    const created_at = _stamp();
    return { id: `${name}-${created_at}`, created_at, ...row };
  });
  tables[name] = [...stored, ...added];
  return Response.json([]);
}

/** Answers the requests of a real client from the rows in `tables`. */
async function _fetchFromTables(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const url = new URL(String(input));
  const name = url.pathname.split("/").at(-1)!;
  if (init?.method === "POST" && name === "user_group_memberships") {
    const interrupt = beforeNextGroupInsert;
    beforeNextGroupInsert = undefined;
    const answer = interrupt?.();
    if (answer) {
      return answer;
    }
  }
  const stored = tables[name] ?? [];
  const filters = [...url.searchParams].filter(([key]) => {
    return !["select", "columns"].includes(key);
  });
  const matches = stored.filter((row) => {
    return filters.every((filter) => {
      return _isMatch(row, filter);
    });
  });
  const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
  if (init?.method === "PATCH") {
    tables[name] = stored.map((row) => {
      return matches.includes(row)
        ? { ...row, ...(body as Row), updated_at: _stamp() }
        : row;
    });
  } else if (init?.method === "DELETE") {
    tables[name] = stored.filter((row) => {
      return !matches.includes(row);
    });
  } else if (init?.method === "POST") {
    return _insertRows({ name, rows: [body as Row | Row[]].flat() });
  }
  return Response.json(
    init?.method === undefined || init.method === "GET"
      ? matches.map(_withParents)
      : [],
  );
}

const dbClient = SupabaseFixtures.createClient(_fetchFromTables);

function _makeRoleGroup(
  id: string,
  roleMatrix: UserAppRolesMatrix,
): RoleGroupWithMatrix {
  return {
    id,
    workspaceId: WORKSPACE_ID,
    name: id,
    isBuiltin: false,
    roleMatrix,
  };
}

const ROLE_GROUPS = [
  _makeRoleGroup("editors", GlobalEditor),
  _makeRoleGroup("viewers", GlobalViewer),
  _makeRoleGroup("viewers-too", GlobalViewer),
  _makeRoleGroup("nothing", EmptyMatrix),
];

async function _save(
  options: Readonly<{
    targetMatrix?: UserAppRolesMatrix;
    userGroupIds?: readonly string[];
    knownRoleGroups?: readonly RoleGroupWithMatrix[];
  }>,
): Promise<void> {
  await saveMemberWorkspaceRoles(
    { dbClient, baseLogger: createWebLogger().setEnabled(false) },
    {
      workspaceId: WORKSPACE_ID,
      membershipId: "membership",
      userId: USER_ID,
      targetMatrix: GlobalViewer,
      userGroupIds: ["north", "south"],
      knownRoleGroups: ROLE_GROUPS,
      ...options,
    },
  );
}

function _storeRoleGroup(roleGroupId: string | null): void {
  tables.workspace_memberships = [
    {
      id: "membership",
      workspace_id: WORKSPACE_ID,
      user_id: USER_ID,
      role_group_id: roleGroupId,
      updated_at: _stamp(),
    },
  ];
}

function _getMembership(): Row | undefined {
  return tables.workspace_memberships?.[0];
}

function _getGroupEntry(userGroupId: string): Row | undefined {
  return tables.user_group_memberships?.find((row) => {
    return row.user_group_id === userGroupId && row.user_id === USER_ID;
  });
}

beforeEach(() => {
  clock = 0;
  beforeNextGroupInsert = undefined;
  tables = {
    role_groups: ROLE_GROUPS.map(({ id, name, roleMatrix }) => {
      return {
        id,
        workspace_id: WORKSPACE_ID,
        name,
        role_group_app_roles:
          Permissions.RolesMatrix.userAppRolesMatrixToRows(roleMatrix),
      };
    }),
    user_groups: [
      { id: "north", workspace_id: WORKSPACE_ID },
      { id: "south", workspace_id: WORKSPACE_ID },
      { id: "west", workspace_id: WORKSPACE_ID },
      { id: "east", workspace_id: WORKSPACE_ID },
      { id: "elsewhere", workspace_id: "another-workspace" },
    ],
    user_group_memberships: [
      ["north", USER_ID],
      ["south", USER_ID],
      ["elsewhere", USER_ID],
      ["north", "someone-else"],
    ].map(([user_group_id, user_id]) => {
      return {
        id: `${user_group_id}-${user_id}`,
        user_group_id,
        user_id,
        created_at: _stamp(),
      };
    }),
  };
  _storeRoleGroup("viewers");
});

describe("saving a member's role and groups", () => {
  it("leaves every stored entry as it was when nothing changed", async () => {
    const before = structuredClone(tables);
    await _save({});
    expect(tables).toEqual(before);
  });

  it("leaves the other entries as they were when a group is added", async () => {
    const before = structuredClone(tables);
    await _save({ userGroupIds: ["north", "south", "west"] });
    expect(tables).toEqual({
      ...before,
      user_group_memberships: [
        ...before.user_group_memberships!,
        expect.objectContaining({ user_group_id: "west", user_id: USER_ID }),
      ],
    });
  });

  it("removes only the entry of a group that was taken away", async () => {
    const before = structuredClone(tables);
    await _save({ userGroupIds: ["south"] });
    expect(tables).toEqual({
      ...before,
      user_group_memberships: before.user_group_memberships!.filter(
        ({ id }) => {
          return id !== `north-${USER_ID}`;
        },
      ),
    });
  });

  it("removes every group of this workspace when none is chosen", async () => {
    await _save({ userGroupIds: [] });
    expect(
      tables.user_group_memberships!.map(({ id }) => {
        return id;
      }),
    ).toEqual([`elsewhere-${USER_ID}`, "north-someone-else"]);
  });

  it("makes a new entry for a group that is removed and added again", async () => {
    const before = _getGroupEntry("north");
    await _save({ userGroupIds: ["south"] });
    await _save({ userGroupIds: ["north", "south"] });
    const after = _getGroupEntry("north");
    expect(after).toBeDefined();
    expect(after?.created_at).not.toBe(before?.created_at);
  });

  it("adds the other groups when someone else adds one at the same time", async () => {
    const theirEntry = {
      id: "theirs",
      user_group_id: "west",
      user_id: USER_ID,
      created_at: _stamp(),
    };
    beforeNextGroupInsert = () => {
      tables.user_group_memberships!.push(theirEntry);
      return undefined;
    };
    await _save({ userGroupIds: ["north", "south", "west", "east"] });
    expect(_getGroupEntry("west")).toEqual(theirEntry);
    expect(_getGroupEntry("east")).toBeDefined();
  });

  it("writes only what is missing when a failed save is tried again", async () => {
    const changes = {
      targetMatrix: GlobalEditor,
      userGroupIds: ["south", "west"],
    };
    const keptEntry = _getGroupEntry("south");
    beforeNextGroupInsert = () => {
      return Response.json({ message: "Server error" }, { status: 500 });
    };
    await expect(_save(changes)).rejects.toThrow("Server error");
    const membershipAfterFailure = _getMembership();
    expect(membershipAfterFailure?.role_group_id).toBe("editors");
    expect(_getGroupEntry("west")).toBeUndefined();

    await _save(changes);
    expect(_getMembership()).toEqual(membershipAfterFailure);
    expect(_getGroupEntry("south")).toEqual(keptEntry);
    expect(_getGroupEntry("north")).toBeUndefined();
    expect(_getGroupEntry("west")).toBeDefined();
  });

  it("fails with the database client's own error when a group is refused", async () => {
    beforeNextGroupInsert = () => {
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
    tables.workspace_memberships = [];
    const before = structuredClone(tables);
    await expect(
      _save({
        targetMatrix: GlobalEditor,
        userGroupIds: ["north", "west"],
      }),
    ).rejects.toThrow("Workspace membership not found.");
    expect(tables).toEqual(before);
  });

  it("changes only the role when only the role differs", async () => {
    const before = structuredClone(tables);
    await _save({ targetMatrix: GlobalEditor });
    expect(_getMembership()?.role_group_id).toBe("editors");
    expect(_getMembership()?.updated_at).not.toBe(
      before.workspace_memberships![0]!.updated_at,
    );
    expect(tables.user_group_memberships).toEqual(
      before.user_group_memberships,
    );
  });

  it("stores a role for a member without one, even one with no rights", async () => {
    _storeRoleGroup(null);
    await _save({ targetMatrix: EmptyMatrix });
    expect(_getMembership()?.role_group_id).toBe("nothing");
  });

  it("keeps a member's role when an equal one is listed before it", async () => {
    _storeRoleGroup("viewers-too");
    const before = _getMembership();
    await _save({});
    expect(_getMembership()).toEqual(before);
  });

  it("does not write the stored role again when the known rights are old", async () => {
    const before = _getMembership();
    await _save({
      targetMatrix: EmptyMatrix,
      knownRoleGroups: [_makeRoleGroup("viewers", EmptyMatrix)],
    });
    expect(_getMembership()).toEqual(before);
  });
});
