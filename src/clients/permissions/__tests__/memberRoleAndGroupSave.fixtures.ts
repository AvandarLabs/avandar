import { Permissions } from "$/models/Permissions/Permissions";
import { SupabaseFixtures } from "@/test-utils/__tests__/SupabaseFixtures";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

type Row = Record<string, unknown>;

/** A write that a test can run something before. */
type InterruptibleWrite =
  | "POST user_group_memberships"
  | "DELETE user_group_memberships"
  | "PATCH workspace_memberships";

/** The workspace of every stored row. */
export const WORKSPACE_ID = "workspace" as Workspace.Id;
/** The member whose access is edited. */
export const MEMBER_ID = "member" as User.Id;
/** The admin who edits the access. */
export const ADMIN_ID = "admin" as User.Id;

const { GlobalAdmin, GlobalEditor, GlobalViewer, EmptyMatrix } =
  Permissions.RolesMatrix.Builtins;

/**
 * The stored rows, who is signed in, and what happens just before a write. An
 * interruption runs once. A response that it returns is the answer.
 */
export const database: {
  tables: Record<string, Row[]>;
  signedInUserId: User.Id;
  interruptions: Partial<
    Record<InterruptibleWrite, () => Response | undefined>
  >;
} = {
  /** The stored rows of each table. */
  tables: {},
  /** The person who is signed in. */
  signedInUserId: ADMIN_ID,
  /** What runs just before a write. */
  interruptions: {},
};

/** A clock that stamps each write like the database does. */
let clock = 0;

/** Gets the time of the next write. */
export function makeTimestamp(): string {
  clock += 1;
  return new Date(clock * 1000).toISOString();
}

/** Adds the parents that a select may embed or filter by. */
function _withParents(row: Row): Row {
  const roleGroup = database.tables.role_groups?.find(({ id }) => {
    return id === row.role_group_id;
  });
  const userGroup = database.tables.user_groups?.find(({ id }) => {
    return id === row.user_group_id;
  });
  return {
    ...row,
    ...("role_group_id" in row ? { role_groups: roleGroup ?? null } : {}),
    ...("user_group_id" in row ? { user_groups: userGroup ?? null } : {}),
  };
}

function _isMatch({
  row,
  condition: [path, filter],
}: Readonly<{ row: Row; condition: readonly [string, string] }>) {
  const value = path.split(".").reduce<unknown>((parent, key) => {
    return (parent as Row | null)?.[key];
  }, _withParents(row));
  const allowed = filter.startsWith("in.(")
    ? filter.slice("in.(".length, -1).split(",")
    : [filter.slice("eq.".length)];
  return allowed.includes(String(value));
}

/** Gets a person's membership of the workspace. */
export function getMembership(userId = MEMBER_ID): Row | undefined {
  return database.tables.workspace_memberships?.find((row) => {
    return row.user_id === userId;
  });
}

/** Gets a person's entry for one user group. */
export function getGroupEntry(
  userGroupId: string,
  userId = MEMBER_ID,
): Row | undefined {
  return database.tables.user_group_memberships?.find((row) => {
    return row.user_group_id === userGroupId && row.user_id === userId;
  });
}

/** Whether the signed-in person may change access, by the stored rows. */
function _isSignedInSettingsAdmin(): boolean {
  const roleGroup = database.tables.role_groups?.find(({ id }) => {
    return id === getMembership(database.signedInUserId)?.role_group_id;
  });
  return ((roleGroup?.role_group_app_roles ?? []) as Row[]).some((right) => {
    return right.app === "settings" && right.role === "admin";
  });
}

/** Whether the group that a row names still exists. */
function _isGroupStored(row: Row): boolean {
  const { role_groups: roleGroup, user_groups: userGroup } = _withParents(row);
  return roleGroup !== null && userGroup !== null;
}

function _refuse(): Response {
  return Response.json(
    { code: "42501", message: "violates row-level security" },
    { status: 403 },
  );
}

/** Stores new rows, unless one repeats a person's entry for a group. */
function _insertRows(options: {
  name: string;
  rows: readonly Row[];
}): Response {
  const { name, rows } = options;
  const isDuplicate =
    name === "user_group_memberships" &&
    rows.some((row) => {
      return getGroupEntry(String(row.user_group_id), row.user_id as User.Id);
    });
  if (isDuplicate) {
    return Response.json(
      { code: "23505", message: "duplicate key value" },
      { status: 409 },
    );
  }
  const added = rows.map((row) => {
    const created_at = makeTimestamp();
    return { id: `${name}-${created_at}`, created_at, ...row };
  });
  database.tables[name] = [...(database.tables[name] ?? []), ...added];
  return Response.json([]);
}

/**
 * Answers a write. As with the real policies, a row that the signed-in person
 * may not change is skipped without an error, and a new value that is not
 * allowed is refused.
 */
function _write(options: {
  name: string;
  method: string;
  matches: readonly Row[];
  rows: readonly Row[];
}): Response {
  const { name, method, rows } = options;
  const isAdmin = _isSignedInSettingsAdmin();
  const matches = isAdmin ? options.matches : [];
  const stored = database.tables[name] ?? [];
  if (method === "DELETE") {
    database.tables[name] = stored.filter((row) => {
      return !matches.includes(row);
    });
    return Response.json([]);
  }
  if (method === "POST") {
    return isAdmin && rows.every(_isGroupStored)
      ? _insertRows({ name, rows })
      : _refuse();
  }
  if (matches.length > 0 && !rows.every(_isGroupStored)) {
    return _refuse();
  }
  database.tables[name] = stored.map((row) => {
    return matches.includes(row)
      ? { ...row, ...rows[0], updated_at: makeTimestamp() }
      : row;
  });
  return Response.json([]);
}

/** Answers the requests of a real client from the stored rows. */
async function _fetchFromTables(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const url = new URL(String(input));
  const name = url.pathname.split("/").at(-1)!;
  const method = init?.method ?? "GET";
  const write = `${method} ${name}` as InterruptibleWrite;
  const interrupt = database.interruptions[write];
  database.interruptions[write] = undefined;
  const answer = interrupt?.();
  if (answer) {
    return answer;
  }
  const filters = [...url.searchParams].filter(([key]) => {
    return !["select", "columns", "order"].includes(key);
  });
  const matches = (database.tables[name] ?? []).filter((row) => {
    return filters.every((filter) => {
      return _isMatch({ row, condition: filter });
    });
  });
  if (method === "GET") {
    return Response.json(matches.map(_withParents));
  }
  const body: unknown = init?.body ? JSON.parse(String(init.body)) : [];
  return _write({ name, method, matches, rows: [body as Row | Row[]].flat() });
}

/** A real client that reads and writes the stored rows. */
export const dbClient = SupabaseFixtures.createClient(_fetchFromTables);

/** Stores which rights a role group gives. */
export function storeRoleGroup(id: string, rights: UserAppRolesMatrix): void {
  const others = (database.tables.role_groups ?? []).filter((row) => {
    return row.id !== id;
  });
  database.tables.role_groups = [
    ...others,
    {
      id,
      workspace_id: WORKSPACE_ID,
      name: id,
      is_builtin: false,
      role_group_app_roles:
        Permissions.RolesMatrix.userAppRolesMatrixToRows(rights),
    },
  ];
}

/** Stores a membership with this role group, in place of any earlier one. */
export function storeMembership(
  roleGroupId: string | null,
  userId = MEMBER_ID,
): void {
  const others = (database.tables.workspace_memberships ?? []).filter((row) => {
    return row.user_id !== userId;
  });
  database.tables.workspace_memberships = [
    ...others,
    {
      id: `membership-${userId}`,
      workspace_id: WORKSPACE_ID,
      user_id: userId,
      role_group_id: roleGroupId,
      updated_at: makeTimestamp(),
    },
  ];
}

/** Ends the member's membership and, like the database, their groups here. */
export function removeMember(): void {
  const { tables } = database;
  tables.workspace_memberships = tables.workspace_memberships!.filter((row) => {
    return row.user_id !== MEMBER_ID;
  });
  tables.user_group_memberships = tables.user_group_memberships!.filter(
    (row) => {
      return row.user_id !== MEMBER_ID || row.user_group_id === "elsewhere";
    },
  );
}

/** Stores a viewer in two groups, and the admin who is signed in. */
export function resetDatabase(): void {
  clock = 0;
  database.signedInUserId = ADMIN_ID;
  database.interruptions = {};
  database.tables = {
    user_groups: [
      { id: "north", workspace_id: WORKSPACE_ID },
      { id: "south", workspace_id: WORKSPACE_ID },
      { id: "west", workspace_id: WORKSPACE_ID },
      { id: "east", workspace_id: WORKSPACE_ID },
      { id: "elsewhere", workspace_id: "another-workspace" },
    ],
    user_group_memberships: [
      ["north", MEMBER_ID],
      ["south", MEMBER_ID],
      ["elsewhere", MEMBER_ID],
      ["north", "someone-else"],
    ].map(([user_group_id, user_id]) => {
      return {
        id: `${user_group_id}-${user_id}`,
        user_group_id,
        user_id,
        created_at: makeTimestamp(),
      };
    }),
  };
  storeRoleGroup("admins", GlobalAdmin);
  storeRoleGroup("editors", GlobalEditor);
  storeRoleGroup("viewers", GlobalViewer);
  storeRoleGroup("viewers-too", GlobalViewer);
  storeRoleGroup("nothing", EmptyMatrix);
  storeMembership("viewers");
  storeMembership("admins", ADMIN_ID);
}
