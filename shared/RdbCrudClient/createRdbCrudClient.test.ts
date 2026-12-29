// @vitest-environment happy-dom
import { makeParserRegistry } from "@avandar/clients";
import { valNotEq } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { RequestEnvelope } from "$/platform/ipc/envelopes.ts";

type Widget = { id: string; name: string };

type WidgetClient = {
  getById: (params: { id: string }) => Promise<Widget | undefined>;
  getCount: (params: object) => Promise<number | null>;
  getPage: (params: { pageSize: number; pageNum: number }) => Promise<unknown>;
  insert: (params: { data: Widget }) => Promise<Widget>;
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
      (listeners.get(channel) ?? []).filter(valNotEq(listener)),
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
