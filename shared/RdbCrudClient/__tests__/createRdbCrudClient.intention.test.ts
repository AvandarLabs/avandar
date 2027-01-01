// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient.ts";
import { createWidgetRdbClient } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { Widget } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import type { SyncHost } from "@avandar/sync";
import type { Intention } from "@avandar/utils";

const { restFrom } = vi.hoisted(() => {
  return { restFrom: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: restFrom };
      },
    },
  };
});

const INTENTION: Intention = {
  operationId: "11111111-1111-4111-8111-111111111111",
  recordId: "22222222-2222-4222-8222-222222222222",
};

const STORED_WIDGET: Widget = { id: INTENTION.recordId, name: "stored" };

/**
 * Makes REST answer inserts with `insert` and a read by ID with `read`.
 * Returns what was inserted and the IDs that were read.
 */
function _stubRestInsert(options: {
  insert: (row: Widget) => Promise<Widget>;
  read?: () => Promise<Widget | undefined>;
}): { insertedRows: Widget[]; readIds: string[] } {
  const insertedRows: Widget[] = [];
  const readIds: string[] = [];
  restFrom.mockImplementation(() => {
    return {
      insert: (row: Widget) => {
        insertedRows.push(row);
        const throwOnError = async () => {
          return { data: await options.insert(row) };
        };
        const single = () => {
          return { throwOnError };
        };
        const select = () => {
          return { single };
        };
        return { select };
      },
      select: () => {
        const throwOnError = async () => {
          return { data: (await options.read?.()) ?? null };
        };
        const maybeSingle = () => {
          return { throwOnError };
        };
        return {
          eq: (_column: string, id: string) => {
            readIds.push(id);
            return { maybeSingle };
          },
        };
      },
    };
  });
  return { insertedRows, readIds };
}

function _makeUniqueViolation(constraint: string): Error {
  return Object.assign(
    new Error(`duplicate key value violates unique constraint "${constraint}"`),
    { code: "23505" },
  );
}

describe("createRdbCrudClient insert with an intention", () => {
  const data: Widget = { id: "", name: "from the page" };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    restFrom.mockReset();
  });

  it("gives the record the ID of the intention", async () => {
    const { insertedRows, readIds } = _stubRestInsert({
      insert: async (row) => {
        return row;
      },
    });

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).resolves.toEqual({ ...data, id: INTENTION.recordId });
    expect(insertedRows).toEqual([{ ...data, id: INTENTION.recordId }]);
    expect(readIds).toEqual([]);
  });

  it("returns the record that an earlier attempt stored", async () => {
    const { readIds } = _stubRestInsert({
      insert: () => {
        return Promise.reject(_makeUniqueViolation("widgets_pkey"));
      },
      read: async () => {
        return STORED_WIDGET;
      },
    });

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).resolves.toEqual(STORED_WIDGET);
    expect(readIds).toEqual([INTENTION.recordId]);
  });

  it.each([
    [
      "finds nothing",
      async () => {
        return undefined;
      },
    ],
    [
      "fails",
      () => {
        return Promise.reject(new Error("connection lost"));
      },
    ],
  ])(
    "throws the error of another unique rule when the read %s",
    async (_outcome, read) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const error = _makeUniqueViolation("widgets_name_key");
      _stubRestInsert({
        insert: () => {
          return Promise.reject(error);
        },
        read,
      });

      await expect(
        createWidgetRdbClient().insert({ data, intention: INTENTION }),
      ).rejects.toBe(error);
    },
  );

  it("logs only why the record could not be read after a conflict", async () => {
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const logMessage = vi.spyOn(console, "log").mockImplementation(() => {});
    const readError = new Error("connection lost");
    _stubRestInsert({
      insert: () => {
        return Promise.reject(_makeUniqueViolation("widgets_pkey"));
      },
      read: () => {
        return Promise.reject(readError);
      },
    });

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).rejects.toThrow("widgets_pkey");
    expect(logError.mock.calls).toEqual([[readError, expect.anything()]]);
    expect(logMessage).not.toHaveBeenCalled();
  });

  it("throws any other error without reading the record", async () => {
    const error = Object.assign(new Error("not allowed"), { code: "42501" });
    const { readIds } = _stubRestInsert({
      insert: () => {
        return Promise.reject(error);
      },
      read: async () => {
        return STORED_WIDGET;
      },
    });

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).rejects.toBe(error);
    expect(readIds).toEqual([]);
  });

  it("throws a unique error of an insert without an intention", async () => {
    const error = _makeUniqueViolation("widgets_pkey");
    const { insertedRows, readIds } = _stubRestInsert({
      insert: () => {
        return Promise.reject(error);
      },
      read: async () => {
        return STORED_WIDGET;
      },
    });

    await expect(createWidgetRdbClient().insert({ data })).rejects.toBe(error);
    expect(insertedRows).toEqual([data]);
    expect(readIds).toEqual([]);
  });

  /**
   * Makes the local host refuse the insert with `code` and answer a read with
   * the stored widget.
   */
  function _stubHostRefusingInsert(code: string) {
    const request = vi.fn<SyncHost["request"]>(async (hostRequest) => {
      if ("changes" in hostRequest) {
        throw Object.assign(new Error("refused"), { code });
      }
      return [STORED_WIDGET];
    });
    const registry: SyncTestHostRegistry = {
      getHostForTable: () => {
        return { request, observe: vi.fn() };
      },
    };
    vi.stubGlobal(SYNC_TEST_HOST_GLOBAL_KEY, registry);
    return request;
  }

  const SENT_INSERT = {
    operationId: INTENTION.operationId,
    changes: [{ key: INTENTION.recordId, kind: "insert" }],
  };

  it("returns the record that the local host says exists already", async () => {
    const request = _stubHostRefusingInsert("row_already_exists");

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).resolves.toEqual(STORED_WIDGET);
    expect(request.mock.calls[0]?.[0]).toMatchObject(SENT_INSERT);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("rejects another local host error without reading the record", async () => {
    const request = _stubHostRefusingInsert("local_commit_failed");

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).rejects.toMatchObject({ code: "local_commit_failed" });
    expect(request.mock.calls[0]?.[0]).toMatchObject(SENT_INSERT);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("throws the refusal of an earlier attempt without reading the record", async () => {
    const request = vi.fn<SyncHost["request"]>().mockResolvedValue({
      operationId: INTENTION.operationId,
      seq: 1,
      state: "refused",
      changeSeq: 2,
      rows: [],
    });
    const registry: SyncTestHostRegistry = {
      getHostForTable: () => {
        return { request, observe: vi.fn() };
      },
    };
    vi.stubGlobal(SYNC_TEST_HOST_GLOBAL_KEY, registry);

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).rejects.toMatchObject({ code: "operation_refused" });
    expect(request).toHaveBeenCalledTimes(1);
  });
});
