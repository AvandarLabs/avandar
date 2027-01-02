// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWidgetRdbClient } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { Widget } from "$/RdbCrudClient/__tests__/createWidgetRdbClient.ts";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { SyncHost } from "@avandar/sync";
import type { Intention } from "@avandar/utils";

const { restFrom, rpc } = vi.hoisted(() => {
  return { restFrom: vi.fn(), rpc: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: restFrom, rpc };
      },
    },
  };
});

const INTENTION: Intention = {
  operationId: "11111111-1111-4111-8111-111111111111",
  recordId: "22222222-2222-4222-8222-222222222222",
};

const STORED_WIDGET: Widget = { id: INTENTION.recordId, name: "stored" };

/** A save as the page sends it. */
type SentInsert = {
  operationId: string;
  changes: Array<{ key: string; data: Widget }>;
};

const CONFLICT = { status: "refused", reason: "conflict" };

function _makeAcceptedAnswer(widget: Widget) {
  return { status: "accepted", rows: { widgets: [widget] } };
}

/**
 * Makes the server answer inserts with `insert` and a read by ID with `read`.
 * Returns what was sent and the IDs that were read.
 */
function _stubServer(options: {
  insert: (row: Widget) => Promise<unknown>;
  read?: () => Promise<Widget | undefined>;
}): { sentInserts: SentInsert[]; readIds: string[] } {
  const sentInserts: SentInsert[] = [];
  const readIds: string[] = [];
  rpc.mockImplementation((_name: string, args: { p_request: SentInsert }) => {
    sentInserts.push(args.p_request);
    return {
      throwOnError: async () => {
        return { data: await options.insert(args.p_request.changes[0]!.data) };
      },
    };
  });
  restFrom.mockImplementation(() => {
    const throwOnError = async () => {
      return { data: (await options.read?.()) ?? null };
    };
    const maybeSingle = () => {
      return { throwOnError };
    };
    return {
      select: () => {
        return {
          eq: (_column: string, id: string) => {
            readIds.push(id);
            return { maybeSingle };
          },
        };
      },
    };
  });
  return { sentInserts, readIds };
}

describe("createRdbCrudClient insert with an intention", () => {
  const data: Widget = { id: "", name: "from the page" };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    restFrom.mockReset();
    rpc.mockReset();
  });

  it("sends the record under both IDs of the intention", async () => {
    const { sentInserts, readIds } = _stubServer({
      insert: async (row) => {
        return _makeAcceptedAnswer(row);
      },
    });
    const savedWidget = { ...data, id: INTENTION.recordId };

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).resolves.toEqual(savedWidget);
    expect(sentInserts).toMatchObject([
      {
        operationId: INTENTION.operationId,
        changes: [{ key: INTENTION.recordId, data: savedWidget }],
      },
    ]);
    expect(readIds).toEqual([]);
  });

  it("returns the record as it is now when the server repeats its answer", async () => {
    const { readIds } = _stubServer({
      insert: async () => {
        return _makeAcceptedAnswer(STORED_WIDGET);
      },
    });

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).resolves.toEqual(STORED_WIDGET);
    expect(readIds).toEqual([]);
  });

  it("returns the record that an earlier attempt stored", async () => {
    const { readIds } = _stubServer({
      insert: async () => {
        return CONFLICT;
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
    "throws the conflict with another record when the read %s",
    async (_outcome, read) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      _stubServer({
        insert: async () => {
          return CONFLICT;
        },
        read,
      });

      await expect(
        createWidgetRdbClient().insert({ data, intention: INTENTION }),
      ).rejects.toMatchObject({
        reason: "conflict",
        code: "row_already_exists",
      });
    },
  );

  it("logs only why the record could not be read after a conflict", async () => {
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const logMessage = vi.spyOn(console, "log").mockImplementation(() => {});
    const readError = new Error("connection lost");
    _stubServer({
      insert: async () => {
        return CONFLICT;
      },
      read: () => {
        return Promise.reject(readError);
      },
    });

    await expect(
      createWidgetRdbClient().insert({ data, intention: INTENTION }),
    ).rejects.toMatchObject({ reason: "conflict" });
    expect(logError.mock.calls).toEqual([[readError, expect.anything()]]);
    expect(logMessage).not.toHaveBeenCalled();
  });

  it.each([
    ["forbidden", "operation_refused"],
    // The earlier attempt with these IDs had other data.
    ["id_reused", "invalid_input"],
  ])(
    "throws the refusal %s without reading the record",
    async (reason, code) => {
      const { readIds } = _stubServer({
        insert: async () => {
          return { status: "refused", reason };
        },
        read: async () => {
          return STORED_WIDGET;
        },
      });

      await expect(
        createWidgetRdbClient().insert({ data, intention: INTENTION }),
      ).rejects.toMatchObject({ reason, code });
      expect(readIds).toEqual([]);
    },
  );

  it("throws a failed request without reading the record", async () => {
    const error = Object.assign(new Error("not signed in"), { code: "42501" });
    const { readIds } = _stubServer({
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

  it("throws the conflict of an insert without an intention", async () => {
    const { readIds } = _stubServer({
      insert: async () => {
        return CONFLICT;
      },
      read: async () => {
        return STORED_WIDGET;
      },
    });

    await expect(
      createWidgetRdbClient().insert({ data }),
    ).rejects.toMatchObject({ reason: "conflict" });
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
