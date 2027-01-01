import {
  beginIntention,
  makeObjectFromEntries,
  objectEntries,
  prop,
  propEq,
} from "@avandar/utils";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import catalogJson from "$/sync/catalog.gen.json";
import {
  ACCESS_COLUMNS,
  COPYABLE_TABLES,
  PUBLICATION_COLUMNS,
} from "@/clients/keptVersions/ConflictClient/ConflictClient.constants";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  Catalog,
  CatalogTable,
  ConflictActions,
  Operation,
  Read,
  RefusedDraft,
  SyncChange,
  SyncRow,
} from "@avandar/sync";

const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222" as Workspace.Id;
const RECORD_ID = "33333333-3333-4333-8333-333333333333";
const VERSION_ID = "44444444-4444-4444-8444-444444444444";
const MY_PROFILE_ID = "55555555-5555-4555-8555-555555555555";

const { rpcMock, restReadMock } = vi.hoisted(() => {
  return { rpcMock: vi.fn(), restReadMock: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  const from = (table: string) => {
    const eq = (_column: string, id: string) => {
      const throwOnError = async () => {
        return { data: restReadMock(table, id) };
      };
      return {
        maybeSingle: () => {
          return { throwOnError };
        },
      };
    };
    return {
      select: () => {
        return { eq };
      },
    };
  };
  return {
    AvaSupabase: {
      db: () => {
        return { from, rpc: rpcMock };
      },
    },
  };
});

const CATALOG = catalogJson as Catalog;
const WRITABLE_TABLES = CATALOG.tables.filter(prop("writable"));

/** The stored rows that the person can read, by table. */
let rows: Readonly<Record<string, SyncRow>> = {};
/** Every change that was saved. */
let sent: SyncChange[] = [];

function _getTable(name: string): CatalogTable {
  return CATALOG.tables.find(propEq("name", name))!;
}

/** A stored record in which every column has a value that names it. */
function _makeRecord(name: string): SyncRow {
  return {
    ...makeObjectFromEntries(
      _getTable(name).columns.map((column) => {
        return [column.name, `old ${column.name}`] as const;
      }),
    ),
    id: RECORD_ID,
    workspace_id: WORKSPACE_ID,
  };
}

function _makeVersion(
  options: Readonly<{ table: string; field: string; value?: unknown }>,
): SyncRow {
  return {
    id: VERSION_ID,
    workspace_id: WORKSPACE_ID,
    table_id: options.table,
    row_id: RECORD_ID,
    field_name: options.field,
    value: options.value ?? "kept",
    deletion_id: null,
  };
}

/** The columns with such a name that the catalog has, as a list per table. */
function _findColumns(
  isMatch: (column: string, table: string) => boolean,
): Partial<Record<string, string[]>> {
  return makeObjectFromEntries(
    WRITABLE_TABLES.map((table) => {
      const names = table.columns.map(prop("name")).filter((name) => {
        return isMatch(name, table.name);
      });
      return [table.name, names.sort()] as const;
    }).filter(([, names]) => {
      return names.length > 0;
    }),
  );
}

function _sortLists(
  lists: Readonly<Partial<Record<string, readonly string[]>>>,
): Partial<Record<string, string[]>> {
  return makeObjectFromEntries(
    objectEntries(lists).map(([table, names]) => {
      return [table, [...(names ?? [])].sort()] as const;
    }),
  );
}

function _answerWeb(): void {
  restReadMock.mockImplementation((table: string, id: string) => {
    const row = rows[table];
    return row?.id === id ? row : null;
  });
  rpcMock.mockImplementation(
    (_name: string, { p_request: request }: { p_request: Operation }) => {
      sent.push(...request.changes);
      const { table } = request.changes[0]!;
      return {
        throwOnError: async () => {
          return { data: { status: "accepted", rows: { [table]: [{}] } } };
        },
      };
    },
  );
}

const syncHost = {
  observe: () => {
    return () => {};
  },
  request: async (request: Operation | Read) => {
    if (!("changes" in request)) {
      const row = rows[request.table];
      return row ? [row] : [];
    }
    sent.push(...request.changes);
    const { operationId } = request;
    const receipt = { operationId, seq: 1, state: "waiting", changeSeq: 1 };
    return { ...receipt, rows: [{}] };
  },
};

beforeEach(() => {
  rows = {};
  sent = [];
  _answerWeb();
});
afterEach(() => {
  vi.resetAllMocks();
});

describe("the lists of columns", () => {
  it("name every column that publishes a record or holds its link", () => {
    expect(_sortLists(PUBLICATION_COLUMNS)).toEqual(
      _findColumns((column) => {
        return (
          ["is_public", "slug", "visibility"].includes(column) ||
          column.startsWith("snapshot_")
        );
      }),
    );
  });

  it("name every column that says who owns, wrote or may open a record", () => {
    expect(_sortLists(ACCESS_COLUMNS)).toEqual(
      _findColumns((column) => {
        return [
          "owner_id",
          "owner_profile_id",
          "is_restricted",
          "author_user_id",
          "user_id",
        ].includes(column);
      }),
    );
  });

  it("allow a copy of dashboards and maps only", () => {
    expect([...COPYABLE_TABLES].sort()).toEqual(["dashboards", "maps"]);
  });
});

const BACKENDS = [
  { name: "the web", getHostForTable: undefined },
  {
    name: "a sync host",
    getHostForTable: () => {
      return syncHost;
    },
  },
];

describe.each(BACKENDS)("through $name", ({ name, getHostForTable }) => {
  let ConflictClient: ConflictActions;

  beforeAll(async () => {
    vi.resetModules();
    if (getHostForTable) {
      // A client asks for its host when it is created.
      vi.stubGlobal("__AVANDAR_SYNC_TEST_HOST__", { getHostForTable });
    }
    ({ ConflictClient } = await import("./ConflictClient"));
    const { UserClient } = await import("@/clients/UserClient");
    const { AvaQueryClient } = await import("@/config/AvaQueryClient");
    // The saved cache is all that a person has of their profile while offline.
    AvaQueryClient.setQueryData(
      UserClient.QueryKeys.getProfile({ workspaceId: WORKSPACE_ID }),
      { profileId: MY_PROFILE_ID },
    );
  }, 60_000);
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  // Every case reads a kept version too, so that table is covered by all.
  const recordTables = WRITABLE_TABLES.map(prop("name")).filter((table) => {
    return table !== "sync_replaced_versions";
  });
  it.each(recordTables)(
    "reads the record of a version of %s",
    async (table) => {
      const record = _makeRecord(table);
      rows = {
        [table]: record,
        sync_replaced_versions: _makeVersion({ table, field: "name" }),
      };
      expect(await ConflictClient.getRecord(VERSION_ID)).toEqual(record);
      expect(restReadMock.mock.calls.length > 0).toBe(name === "the web");
    },
  );

  it("restores a kept value as a new edit of the record that was shown", async () => {
    const record = _makeRecord("dashboards");
    rows = {
      dashboards: record,
      sync_replaced_versions: _makeVersion({
        table: "dashboards",
        field: "config",
        value: { "Region 1": null },
      }),
    };
    const from = (await ConflictClient.getRecord(VERSION_ID))!;
    await ConflictClient.restore({ versionId: VERSION_ID, from });
    expect(sent).toEqual([
      {
        table: "dashboards",
        key: RECORD_ID,
        kind: "update",
        data: { config: { "Region 1": null } },
        from: { config: "old config" },
      },
    ]);
  });

  it.each([
    { table: "dashboards", field: "visibility" },
    { table: "maps", field: "is_public" },
    { table: "maps", field: "slug" },
    { table: "datasets", field: "is_restricted" },
    { table: "crosswalks", field: "owner_profile_id" },
    { table: "workspaces", field: "owner_id" },
    { table: "comment_reactions", field: "user_id" },
    { table: "comments", field: "author_user_id" },
  ])("does not restore $field of $table", async ({ table, field }) => {
    const record = _makeRecord(table);
    rows = {
      [table]: record,
      sync_replaced_versions: _makeVersion({ table, field }),
    };
    await expect(
      ConflictClient.restore({ versionId: VERSION_ID, from: record }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
    expect(sent).toEqual([]);
  });

  it("restores nothing that is on a list", async () => {
    const listed = [PUBLICATION_COLUMNS, ACCESS_COLUMNS].flatMap((lists) => {
      return objectEntries(lists).flatMap(([table, names]) => {
        return (names ?? []).map((field) => {
          return { table, field };
        });
      });
    });
    expect(listed.length).toBeGreaterThan(20);
    for (const { table, field } of listed) {
      rows = { sync_replaced_versions: _makeVersion({ table, field }) };
      await expect(
        ConflictClient.restore({
          versionId: VERSION_ID,
          from: _makeRecord(table),
        }),
        `${table}.${field}`,
      ).rejects.toMatchObject({ code: "unsupported_operation" });
    }
    expect(sent).toEqual([]);
  });

  it.each(["dashboards", "maps"])(
    "copies one of the %s for the person who asks",
    async (table) => {
      const intention = beginIntention();
      const deletedRecord = {
        ..._makeRecord(table),
        config: { "Region 1": null },
        is_restricted: true,
      };
      const copyId = await ConflictClient.copyAsNew({
        table,
        deletedRecord,
        intention,
      });

      expect(copyId).toBe(intention.recordId);
      // No link, publication, owner or time of the original.
      expect(sent).toEqual([
        {
          table,
          key: copyId,
          kind: "insert",
          data: {
            id: copyId,
            workspace_id: WORKSPACE_ID,
            name: "old name",
            description: "old description",
            config: { "Region 1": null },
            is_restricted: true,
            owner_profile_id: MY_PROFILE_ID,
          },
        },
      ]);
    },
  );

  it("copies no record of another table", async () => {
    const others = WRITABLE_TABLES.map(prop("name")).filter((table) => {
      return table !== "dashboards" && table !== "maps";
    });
    expect(others).toContain("datasets");
    for (const table of others) {
      const deletedRecord = _makeRecord(table);
      const draft: RefusedDraft = {
        kind: "update",
        table,
        key: RECORD_ID,
        data: {},
        deletedRecord,
      };
      expect(ConflictClient.getRefusedActions(draft), table).toEqual([]);
      await expect(
        ConflictClient.copyAsNew({
          table,
          deletedRecord,
          intention: beginIntention(),
        }),
        table,
      ).rejects.toMatchObject({ code: "unsupported_operation" });
    }
    expect(sent).toEqual([]);
  });

  it("offers a copy of a deleted map, and only the text of one that exists", () => {
    const draft: RefusedDraft = {
      kind: "update",
      table: "maps",
      key: RECORD_ID,
      data: { name: "Mine" },
      deletedRecord: _makeRecord("maps"),
    };
    expect(ConflictClient.getRefusedActions(draft)).toEqual(["saveAsCopy"]);
    expect(
      ConflictClient.getRefusedActions({ ...draft, deletedRecord: null }),
    ).toEqual(["applyAgain"]);
  });
});
