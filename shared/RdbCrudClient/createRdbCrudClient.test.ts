// @vitest-environment happy-dom
import { makeParserRegistry } from "@avandar/clients";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import {
  createRdbCrudClient,
  SYNC_TEST_HOST_GLOBAL_KEY,
} from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { RequestEnvelope } from "$/platform/ipc/envelopes.ts";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { SyncHost } from "@avandar/sync";
import type { Intention } from "@avandar/utils";

type Widget = { id: string; name: string };

type WidgetClient = {
  getById: (params: { id: string }) => Promise<Widget | undefined>;
  getCount: (params: object) => Promise<number | null>;
  getPage: (params: { pageSize: number; pageNum: number }) => Promise<unknown>;
  insert: (params: {
    data: Widget;
    intention?: Intention;
  }) => Promise<Widget>;
  bulkInsert: (params: { data: Widget[] }) => Promise<Widget[]>;
  update: (params: { id: string; data: { name: string } }) => Promise<Widget>;
  delete: (params: { id: string }) => Promise<void>;
  bulkDelete: (params: { ids: string[] }) => Promise<void>;
  getNamesFromRest: () => Promise<string[]>;
};

const REST_WIDGET: Widget = { id: "w1", name: "from REST" };
const SQLITE_WIDGET: Widget = { id: "w1", name: "from SQLite" };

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

/** Every CRUD operation, called the way a client consumer calls it. */
const CRUD_CALLS: ReadonlyArray<
  [name: string, call: (client: WidgetClient) => Promise<unknown>]
> = [
  [
    "getById",
    (client) => {
      return client.getById({ id: "w1" });
    },
  ],
  [
    "getCount",
    (client) => {
      return client.getCount({});
    },
  ],
  [
    "getPage",
    (client) => {
      return client.getPage({ pageSize: 10, pageNum: 0 });
    },
  ],
  [
    "insert",
    (client) => {
      return client.insert({ data: SQLITE_WIDGET });
    },
  ],
  [
    "bulkInsert",
    (client) => {
      return client.bulkInsert({ data: [SQLITE_WIDGET] });
    },
  ],
  [
    "update",
    (client) => {
      return client.update({ id: "w1", data: { name: "renamed" } });
    },
  ],
  [
    "delete",
    (client) => {
      return client.delete({ id: "w1" });
    },
  ],
  [
    "bulkDelete",
    (client) => {
      return client.bulkDelete({ ids: ["w1"] });
    },
  ],
];

function _createWidgetClient(): WidgetClient {
  const WidgetSchema = z.object({ id: z.string(), name: z.string() });
  // `widgets` is not a registered Supabase table, so the spec cannot satisfy
  // the factory's table-name constraint.
  const client: object = createRdbCrudClient({
    modelName: "Widget",
    tableName: "widgets",
    dbTablePrimaryKey: "id",
    parsers: makeParserRegistry<never>().build({
      modelName: "Widget",
      DBReadSchema: WidgetSchema,
      fromDBReadToModelRead: (row: Widget) => {
        return row;
      },
      fromModelInsertToDBInsert: (model: Widget) => {
        return model;
      },
      fromModelUpdateToDBUpdate: (model: Partial<Widget>) => {
        return model;
      },
    } as never),
    queries: ({ dbClient }: { dbClient: { from: typeof restFrom } }) => {
      return {
        getNamesFromRest: async () => {
          const { data } = await dbClient.from("widgets").select("name");
          return data;
        },
      };
    },
  } as never);
  return client as WidgetClient;
}

type ChannelListener = {
  callback: (message: unknown) => void;
  requestId?: string;
};

function _registerListener(options: {
  listeners: Map<string, ChannelListener[]>;
  channel: string;
  callback: (message: unknown) => void;
  requestId?: string;
}): () => void {
  const { listeners, channel, callback, requestId } = options;
  const listener = { callback, requestId };
  listeners.set(channel, [...(listeners.get(channel) ?? []), listener]);
  return () => {
    listeners.set(
      channel,
      (listeners.get(channel) ?? []).filter((entry) => {
        return entry !== listener;
      }),
    );
  };
}

function _takeMatchingListeners(options: {
  listeners: Map<string, ChannelListener[]>;
  channel: string;
  requestId: string;
}): ChannelListener[] {
  const { listeners, channel, requestId } = options;
  const matching = (listeners.get(channel) ?? []).filter((entry) => {
    return entry.requestId === undefined || entry.requestId === requestId;
  });
  listeners.set(
    channel,
    (listeners.get(channel) ?? []).filter((entry) => {
      return !matching.includes(entry);
    }),
  );
  return matching;
}

function _makeSqliteReplyResult(options: {
  channel: string;
  boundId: unknown;
}): unknown {
  const { channel, boundId } = options;
  if (channel === "rdb.query") {
    return { rows: [{ ...SQLITE_WIDGET, id: String(boundId) }] };
  }
  return { changes: 1, lastInsertRowid: 1 };
}

/**
 * Installs a bridge that behaves like the desktop one: a reply reaches only
 * the listener waiting for that request ID.
 */
function _installFakeBridge(): { sentChannels: string[] } {
  const sentChannels: string[] = [];
  const listeners = new Map<string, ChannelListener[]>();
  __setIpcBridgeForTests({
    once: (channel, callback, requestId) => {
      return _registerListener({ listeners, channel, callback, requestId });
    },
    send: (channel, message) => {
      sentChannels.push(channel);
      const { id, payload } = message as RequestEnvelope;
      const [boundId] = (payload as { params: unknown[] }).params;
      setTimeout(() => {
        _takeMatchingListeners({
          listeners,
          channel: `${channel}.reply`,
          requestId: id,
        }).forEach((entry) => {
          entry.callback({
            id,
            ok: true,
            result: _makeSqliteReplyResult({ channel, boundId }),
          });
        });
      }, 1);
    },
  });
  return { sentChannels };
}

function _enterDesktopShell(): void {
  vi.stubGlobal("__electrobunWebviewId", 1);
}

function _publishDesktopMarker(): void {
  document.documentElement.dataset.avaPlatform = "desktop";
}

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
  read?: () => Promise<Widget | null>;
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
      _createWidgetClient().insert({ data, intention: INTENTION }),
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
      _createWidgetClient().insert({ data, intention: INTENTION }),
    ).resolves.toEqual(STORED_WIDGET);
    expect(readIds).toEqual([INTENTION.recordId]);
  });

  it.each([
    [
      "finds nothing",
      async () => {
        return null;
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
        _createWidgetClient().insert({ data, intention: INTENTION }),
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
      _createWidgetClient().insert({ data, intention: INTENTION }),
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
      _createWidgetClient().insert({ data, intention: INTENTION }),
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

    await expect(_createWidgetClient().insert({ data })).rejects.toBe(error);
    expect(insertedRows).toEqual([data]);
    expect(readIds).toEqual([]);
  });

  it.each([
    { code: "row_already_exists", stored: true },
    { code: "local_commit_failed", stored: false },
  ])(
    "answers $code of the local host with the record: $stored",
    async ({ code, stored }) => {
      const request = vi.fn<SyncHost["request"]>(async (op) => {
        if ("changes" in op) {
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
      const inserted = _createWidgetClient().insert({
        data,
        intention: INTENTION,
      });

      if (stored) {
        await expect(inserted).resolves.toEqual(STORED_WIDGET);
      } else {
        await expect(inserted).rejects.toMatchObject({ code });
      }
      expect(request.mock.calls[0]?.[0]).toMatchObject({
        operationId: INTENTION.operationId,
        changes: [{ key: INTENTION.recordId, kind: "insert" }],
      });
      expect(request).toHaveBeenCalledTimes(stored ? 2 : 1);
    },
  );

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
      _createWidgetClient().insert({ data, intention: INTENTION }),
    ).rejects.toMatchObject({ code: "operation_refused" });
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("createRdbCrudClient", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    restFrom.mockImplementation(() => {
      return {
        select: (columns: string) => {
          if (columns === "name") {
            return Promise.resolve({ data: [REST_WIDGET.name] });
          }
          return {
            eq: () => {
              return {
                maybeSingle: () => {
                  return {
                    throwOnError: () => {
                      return Promise.resolve({ data: REST_WIDGET });
                    },
                  };
                },
              };
            },
          };
        },
      };
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    restFrom.mockReset();
    __setIpcBridgeForTests(undefined);
    delete document.documentElement.dataset.avaPlatform;
  });

  it("reads from Supabase REST on web without waiting", async () => {
    const client = _createWidgetClient();

    await expect(client.getById({ id: "w1" })).resolves.toEqual(REST_WIDGET);
    expect(restFrom).toHaveBeenCalledWith("widgets");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reads from SQLite when the desktop marker appears after the client was created", async () => {
    const client = _createWidgetClient();
    _enterDesktopShell();
    _publishDesktopMarker();
    _installFakeBridge();

    const read = client.getById({ id: "w1" });
    await vi.advanceTimersByTimeAsync(100);

    await expect(read).resolves.toEqual(SQLITE_WIDGET);
    expect(restFrom).not.toHaveBeenCalled();
  });

  it.each(CRUD_CALLS)(
    "holds %s until the desktop page is ready, then runs it on SQLite",
    async (_name, call) => {
      _enterDesktopShell();
      const client = _createWidgetClient();
      const onSettled = vi.fn();
      const operation = call(client);
      void operation.then(onSettled, onSettled);

      await vi.advanceTimersByTimeAsync(1_000);
      expect(onSettled).not.toHaveBeenCalled();
      expect(restFrom).not.toHaveBeenCalled();

      _publishDesktopMarker();
      const { sentChannels } = _installFakeBridge();
      await vi.advanceTimersByTimeAsync(1_000);

      await operation;
      expect(sentChannels.length).toBeGreaterThan(0);
      expect(restFrom).not.toHaveBeenCalled();
    },
  );

  it("rejects instead of using REST when the desktop page never becomes ready", async () => {
    _enterDesktopShell();
    const rejection = expect(
      _createWidgetClient().getById({ id: "w1" }),
    ).rejects.toThrow(/desktop app did not finish starting/i);

    await vi.advanceTimersByTimeAsync(60_000);

    await rejection;
    expect(restFrom).not.toHaveBeenCalled();
  });

  it("answers every read that was waiting for the desktop page with its own row", async () => {
    _enterDesktopShell();
    const client = _createWidgetClient();
    const reads = Promise.all(
      ["w1", "w2", "w3"].map((id) => {
        return client.getById({ id });
      }),
    );
    const assertion = expect(reads).resolves.toEqual([
      { ...SQLITE_WIDGET, id: "w1" },
      { ...SQLITE_WIDGET, id: "w2" },
      { ...SQLITE_WIDGET, id: "w3" },
    ]);

    _publishDesktopMarker();
    _installFakeBridge();
    await vi.advanceTimersByTimeAsync(1_000);

    await assertion;
  });

  it("gives custom queries the Supabase client on desktop", async () => {
    _enterDesktopShell();
    _publishDesktopMarker();
    _installFakeBridge();

    await expect(_createWidgetClient().getNamesFromRest()).resolves.toEqual([
      REST_WIDGET.name,
    ]);
  });
});
