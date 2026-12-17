/**
 * Tests that `UserFootprintReader.read` sees every row a footprint read
 * matches. The fake service-role client cuts each response off at 1,000 rows,
 * as PostgREST's `max_rows` does, so a read that does not page loses the rows
 * after the first 1,000, and with them any blocker listed there.
 */
import { UserFootprintReader } from "@ava-cli/UserCli/UserDeleteCli/UserFootprintReader/UserFootprintReader";
import { prop, propEq } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type {
  UserFootprint,
  WorkspaceRowCount,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

/** The most rows the fake returns for one request, as PostgREST does. */
const POSTGREST_MAX_ROWS = 1000;

const USER_ID = "user-deleted";
const USER_EMAIL = "deleted@example.com";
const OTHER_USER_ID = "user-other";
const OWNED_WORKSPACE_ID = "workspace-owned";
const OTHER_WORKSPACE_ID = "workspace-other";
const GOOGLE_ACCOUNT_ID = "google-account";

/** The id `_buildRows` gives the 1,001st row, the first one cut off. */
const ROW_1001_ID = "row-1000";

type FakeRow = Readonly<{ id: string } & Record<string, string>>;
type FakeTables = Readonly<Record<string, readonly FakeRow[]>>;

type FakeQueryState = Readonly<{
  rows: readonly FakeRow[];
  isHead: boolean;
  sortColumn: string | undefined;
  rowRange: Readonly<{ from: number; to: number }> | undefined;
}>;

type FakeResponse = Readonly<{
  data: readonly FakeRow[] | null;
  count: number | null;
  error: null;
}>;

/** The workspaces and Google account every scenario starts from. */
const BASE_TABLES: FakeTables = {
  workspaces: [
    { id: OWNED_WORKSPACE_ID, owner_id: USER_ID, name: "Owned" },
    { id: OTHER_WORKSPACE_ID, owner_id: OTHER_USER_ID, name: "Other" },
  ],
  tokens__google: [
    { id: "token", user_id: USER_ID, google_account_id: GOOGLE_ACCOUNT_ID },
  ],
};

function _respondToFakeQuery(state: FakeQueryState): FakeResponse {
  if (state.isHead) {
    return { data: null, count: state.rows.length, error: null };
  }
  const { sortColumn } = state;
  const sortedRows =
    sortColumn === undefined
      ? state.rows
      : state.rows.toSorted((row, otherRow) => {
          return (row[sortColumn] ?? "").localeCompare(
            otherRow[sortColumn] ?? "",
          );
        });
  const from = state.rowRange?.from ?? 0;
  const to = state.rowRange?.to ?? Number.POSITIVE_INFINITY;
  return {
    data: sortedRows.slice(from, to + 1).slice(0, POSTGREST_MAX_ROWS),
    count: null,
    error: null,
  };
}

function _createFakeFilters(state: FakeQueryState) {
  const filter = (isKept: (row: FakeRow) => boolean) => {
    return _createFakeQuery({ ...state, rows: state.rows.filter(isKept) });
  };
  return {
    eq: (column: string, value: string) => {
      return filter((row) => {
        return row[column] === value;
      });
    },
    neq: (column: string, value: string) => {
      return filter((row) => {
        return row[column] !== value;
      });
    },
    in: (column: string, values: readonly string[]) => {
      const kept = new Set(values);
      return filter((row) => {
        return kept.has(row[column] ?? "");
      });
    },
    ilike: (column: string, pattern: string) => {
      return filter((row) => {
        return row[column]?.toLowerCase() === pattern.toLowerCase();
      });
    },
    // Only the `not.in.(a,b)` form the readers send.
    not: (column: string, _operator: "in", value: string) => {
      const excluded = new Set(value.slice(1, -1).split(","));
      return filter((row) => {
        return !excluded.has(row[column] ?? "");
      });
    },
  };
}

function _createFakeQuery(state: FakeQueryState) {
  const query = {
    ..._createFakeFilters(state),
    select: (_columns: string, options?: Readonly<{ head?: boolean }>) => {
      return _createFakeQuery({ ...state, isHead: options?.head === true });
    },
    order: (column: string) => {
      return _createFakeQuery({ ...state, sortColumn: column });
    },
    range: (from: number, to: number) => {
      return _createFakeQuery({ ...state, rowRange: { from, to } });
    },
    throwOnError: () => {
      return query;
    },
    maybeSingle: () => {
      return {
        throwOnError: async () => {
          return { data: state.rows[0] ?? null };
        },
      };
    },
    then: (
      onFulfilled: (response: FakeResponse) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => {
      return Promise.resolve(_respondToFakeQuery(state)).then(
        onFulfilled,
        onRejected,
      );
    },
  };
  return query;
}

function _createFakeClient(tables: FakeTables): AvaSupabaseDBClient {
  const fakeUser = {
    id: USER_ID,
    email: USER_EMAIL,
    created_at: "2026-01-01T00:00:00Z",
    last_sign_in_at: null,
  };
  // A fake of only the calls UserFootprintReader.read makes. SupabaseClient is
  // far too large to implement in a test, so this one cast is unavoidable.
  return {
    auth: {
      admin: {
        getUserById: async () => {
          return { data: { user: fakeUser }, error: null };
        },
      },
    },
    from: (table: string) => {
      return _createFakeQuery({
        rows: tables[table] ?? [],
        isHead: false,
        sortColumn: undefined,
        rowRange: undefined,
      });
    },
    storage: {
      from: () => {
        return {
          list: async () => {
            return { data: [], error: null };
          },
        };
      },
    },
  } as unknown as AvaSupabaseDBClient;
}

/** `numRows` rows with ids that sort in the order they are built. */
function _buildRows({
  numRows,
  makeRow,
}: Readonly<{
  numRows: number;
  makeRow: (id: string) => FakeRow;
}>): FakeRow[] {
  return Array.from({ length: numRows }, (_, index) => {
    return makeRow(`row-${String(index).padStart(4, "0")}`);
  });
}

function _readFootprint(tables: FakeTables): Promise<UserFootprint> {
  return UserFootprintReader.read({
    supabaseAdminClient: _createFakeClient({ ...BASE_TABLES, ...tables }),
    userId: USER_ID,
  });
}

describe("UserFootprintReader.read past PostgREST's 1,000-row limit", () => {
  it("finds another member of an owned workspace listed after 1,000 owned workspaces", async () => {
    const footprint = await _readFootprint({
      workspaces: _buildRows({
        numRows: 1001,
        makeRow: (id) => {
          return { id, owner_id: USER_ID, name: id };
        },
      }),
      workspace_memberships: [
        { id: "member", workspace_id: ROW_1001_ID, user_id: OTHER_USER_ID },
      ],
    });

    const lastWorkspace = footprint.ownedWorkspaces.find(
      propEq("id", ROW_1001_ID),
    );
    expect(lastWorkspace?.otherMemberCount).toBe(1);
  });

  it.each([
    {
      blocker: "a dataset",
      table: "datasets",
      userColumn: "owner_id",
      userValue: USER_ID,
      getCounts: (footprint: UserFootprint) => {
        return footprint.resourcesInOtherWorkspaces.dataset;
      },
    },
    {
      blocker: "an assigned case",
      table: "individuals",
      userColumn: "assigned_to",
      userValue: USER_ID,
      getCounts: (footprint: UserFootprint) => {
        return footprint.assignedCasesInOtherWorkspaces;
      },
    },
    {
      blocker: "a Google Sheet on the user's account",
      table: "datasets__google_sheets",
      userColumn: "google_account_id",
      userValue: GOOGLE_ACCOUNT_ID,
      getCounts: (footprint: UserFootprint) => {
        return footprint.googleSheetsInOtherWorkspaces;
      },
    },
  ])(
    "finds $blocker in another workspace listed after 1,000 in an owned one",
    async ({ table, userColumn, userValue, getCounts }) => {
      const rows = _buildRows({
        numRows: 1001,
        makeRow: (id) => {
          const workspaceId =
            id === ROW_1001_ID ? OTHER_WORKSPACE_ID : OWNED_WORKSPACE_ID;
          return { id, workspace_id: workspaceId, [userColumn]: userValue };
        },
      });

      const footprint = await _readFootprint({ [table]: rows });

      const expected: WorkspaceRowCount[] = [
        { workspaceId: OTHER_WORKSPACE_ID, numRows: 1 },
      ];
      expect(getCounts(footprint)).toEqual(expected);
    },
  );

  it("finds billing for another workspace listed after 1,000 billed owned workspaces", async () => {
    const ownedWorkspaces = _buildRows({
      numRows: 1000,
      makeRow: (id) => {
        return { id, owner_id: USER_ID, name: id };
      },
    });
    const billedWorkspaceIds = [
      ...ownedWorkspaces.map(prop("id")),
      OTHER_WORKSPACE_ID,
    ];

    const footprint = await _readFootprint({
      workspaces: [...ownedWorkspaces, ...(BASE_TABLES.workspaces ?? [])],
      subscriptions: billedWorkspaceIds.map((workspaceId) => {
        return {
          id: `subscription-${workspaceId}`,
          workspace_id: workspaceId,
          subscription_owner_id: USER_ID,
        };
      }),
    });

    expect(footprint.billingOwnerOfOtherWorkspaceIds).toEqual([
      OTHER_WORKSPACE_ID,
    ]);
  });

  it.each<
    Readonly<{
      fact: string;
      table: string;
      userColumns: Readonly<Record<string, string>>;
      getCount: (footprint: UserFootprint) => number;
    }>
  >([
    {
      fact: "comment",
      table: "comments",
      userColumns: { author_user_id: USER_ID },
      getCount: (footprint: UserFootprint) => {
        return footprint.clearedRowCounts.comment;
      },
    },
    {
      fact: "membership",
      table: "workspace_memberships",
      userColumns: { user_id: USER_ID },
      getCount: (footprint: UserFootprint) => {
        return footprint.otherMembershipCount;
      },
    },
    {
      fact: "share grant",
      table: "resource_shares",
      userColumns: { principal_type: "user", principal_id: USER_ID },
      getCount: (footprint: UserFootprint) => {
        return footprint.shareGrantCount;
      },
    },
  ])(
    "counts every $fact in other workspaces past the first 1,000",
    async ({ table, userColumns, getCount }) => {
      const ownedRow = {
        id: "owned",
        workspace_id: OWNED_WORKSPACE_ID,
        ...userColumns,
      };
      const otherRows = _buildRows({
        numRows: 1001,
        makeRow: (id) => {
          return { id, workspace_id: `workspace-${id}`, ...userColumns };
        },
      });

      const footprint = await _readFootprint({
        [table]: [ownedRow, ...otherRows],
      });

      expect(getCount(footprint)).toBe(1001);
    },
  );

  it("lists every invite to the user's email past the first 1,000", async () => {
    const footprint = await _readFootprint({
      workspace_invites: _buildRows({
        numRows: 1001,
        makeRow: (id) => {
          return { id, email: USER_EMAIL, workspace_id: `workspace-${id}` };
        },
      }),
    });

    expect(footprint.emailInviteIds).toHaveLength(1001);
  });

  it("names every blocking workspace past the first 1,000", async () => {
    const otherWorkspaces = _buildRows({
      numRows: 1001,
      makeRow: (id) => {
        return { id, owner_id: OTHER_USER_ID, name: `Workspace ${id}` };
      },
    });

    const footprint = await _readFootprint({
      workspaces: otherWorkspaces,
      datasets: otherWorkspaces.map((workspace) => {
        return {
          id: `dataset-${workspace.id}`,
          workspace_id: workspace.id,
          owner_id: USER_ID,
        };
      }),
    });

    expect(Object.keys(footprint.workspaceNamesById)).toHaveLength(1001);
  });
});
