import { makeObjectFromEntries, objectEntries, prop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import catalogJson from "$/sync/catalog.gen.json";
import {
  ACCESS_COLUMNS,
  COPYABLE_TABLES,
  PUBLICATION_COLUMNS,
} from "@/clients/keptVersions/ConflictClient/ConflictClient.constants";
import type { Catalog, Operation, SyncChange, SyncRow } from "@avandar/sync";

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
