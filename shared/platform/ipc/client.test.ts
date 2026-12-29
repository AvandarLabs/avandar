// @vitest-isolate
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __setIpcBridgeForTests,
  callIpc,
  isIpcBridgeAvailable,
} from "$/platform/ipc/client.ts";
import { defineIpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";
import type { IpcBridge } from "$/platform/ipc/client.ts";
import type {
  ReplyEnvelope,
  RequestEnvelope,
} from "$/platform/ipc/envelopes.ts";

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

/**
 * Creates a bridge that delivers each reply only to the listener waiting
 * for that request ID, as the desktop bridge does.
 */
function _createChannelBridge(): {
  bridge: IpcBridge;
  deliverReply: (options: { requestIndex: number; result: unknown }) => void;
} {
  const requests: Array<{ channel: string; id: string }> = [];
  const listeners = new Map<string, ChannelListener[]>();
  return {
    bridge: {
      once: (channel, callback, requestId) => {
        return _registerListener({
          listeners,
          channel,
          callback,
          requestId,
        });
      },
      send: (channel, message) => {
        requests.push({ channel, id: (message as RequestEnvelope).id });
      },
    },
    deliverReply: ({ requestIndex, result }) => {
      const { channel, id } = requests[requestIndex]!;
      _takeMatchingListeners({
        listeners,
        channel: `${channel}.reply`,
        requestId: id,
      }).forEach((entry) => {
        entry.callback({ id, ok: true, result } satisfies ReplyEnvelope);
      });
    },
  };
}

describe("callIpc", () => {
  const sendMock = vi.fn();
  const onceMock = vi.fn();

  beforeEach(() => {
    __setIpcBridgeForTests({
      send: sendMock,
      once: onceMock,
    } satisfies IpcBridge);
  });

  afterEach(() => {
    sendMock.mockReset();
    onceMock.mockReset();
    __setIpcBridgeForTests(undefined);
    delete (globalThis as { electrobun?: unknown }).electrobun;
  });

  it("sends a request with a unique id and resolves with the parsed response", async () => {
    const contract = defineIpcContract<{ a: number }, { b: number }>(
      "test.echo",
    );

    onceMock.mockImplementation(
      (_channel: string, cb: (msg: unknown) => void) => {
        Promise.resolve().then(() => {
          const sentEnvelope = sendMock.mock.calls[0]?.[1] as RequestEnvelope;
          cb({
            id: sentEnvelope.id,
            ok: true,
            result: { b: 42 },
          } satisfies ReplyEnvelope);
        });
      },
    );

    const result = await callIpc(contract, { a: 1 });
    expect(result).toEqual({ b: 42 });

    expect(sendMock).toHaveBeenCalledOnce();
    expect(sendMock).toHaveBeenCalledWith("test.echo", {
      id: expect.any(String) as unknown,
      payload: { a: 1 },
    });
    const sentRequest: RequestEnvelope = sendMock.mock.calls[0]![1];
    expect(onceMock).toHaveBeenCalledWith(
      "test.echo.reply",
      expect.any(Function),
      sentRequest.id,
    );
  });

  it("rejects when the server replies with ok: false", async () => {
    const contract = defineIpcContract<Record<string, never>, { ok: true }>(
      "test.fails",
    );

    onceMock.mockImplementation(
      (_channel: string, cb: (msg: unknown) => void) => {
        Promise.resolve().then(() => {
          const sentEnvelope = sendMock.mock.calls[0]?.[1] as RequestEnvelope;
          cb({
            id: sentEnvelope.id,
            ok: false,
            error: "boom",
          } satisfies ReplyEnvelope);
        });
      },
    );

    await expect(callIpc(contract, {})).rejects.toThrow(/boom/);
  });

  it("rejects on id mismatch (defensive: the bridge should guarantee one reply per id)", async () => {
    const contract = defineIpcContract<{ a: number }, { b: number }>(
      "test.mismatch",
    );

    onceMock.mockImplementation(
      (_channel: string, cb: (msg: unknown) => void) => {
        Promise.resolve().then(() => {
          cb({
            id: "some-other-id",
            ok: true,
            result: { b: 99 },
          } satisfies ReplyEnvelope);
        });
      },
    );

    await expect(callIpc(contract, { a: 1 })).rejects.toThrow(/id mismatch/i);
  });

  it("resolves overlapping calls with each request's own reply", async () => {
    const contract = defineIpcContract<{ a: number }, { b: number }>(
      "test.overlap",
    );
    const { bridge, deliverReply } = _createChannelBridge();
    __setIpcBridgeForTests(bridge);

    const first = callIpc(contract, { a: 1 });
    const second = callIpc(contract, { a: 2 });
    const settled = Promise.all([first, second]);
    deliverReply({ requestIndex: 1, result: { b: 2 } });
    deliverReply({ requestIndex: 0, result: { b: 1 } });

    await expect(settled).resolves.toEqual([{ b: 1 }, { b: 2 }]);
  });

  it("resolves a later call when an earlier reply was lost", async () => {
    const contract = defineIpcContract<{ a: number }, { b: number }>(
      "test.lost",
    );
    const { bridge, deliverReply } = _createChannelBridge();
    __setIpcBridgeForTests(bridge);

    const onLostCallSettled = vi.fn();
    void callIpc(contract, { a: 1 }).then(onLostCallSettled, onLostCallSettled);
    const later = callIpc(contract, { a: 2 });
    deliverReply({ requestIndex: 1, result: { b: 2 } });

    await expect(later).resolves.toEqual({ b: 2 });
    expect(onLostCallSettled).not.toHaveBeenCalled();
  });

  it("throws synchronously when no IPC bridge is available", async () => {
    __setIpcBridgeForTests(undefined);
    const contract = defineIpcContract<Record<string, never>, { ok: true }>(
      "test.no-bridge",
    );

    await expect(callIpc(contract, {})).rejects.toThrow(
      /Electrobun IPC bridge not available/,
    );
  });

  it("revalidates live globalThis.electrobun across removal, malformed objects, and replacement", async () => {
    __setIpcBridgeForTests(undefined);
    const contract = defineIpcContract<{ v: number }, { from: string }>(
      "test.live-bridge",
    );
    const bridgeASend = vi.fn();
    const bridgeBSend = vi.fn();
    const makeEchoBridge = (
      label: string,
      sendSpy: ReturnType<typeof vi.fn>,
    ) => {
      const listeners = new Map<string, (msg: unknown) => void>();
      return {
        once: (
          channel: string,
          cb: (msg: unknown) => void,
          requestId?: string,
        ) => {
          const key = `${channel}:${requestId ?? ""}`;
          listeners.set(key, cb);
          return () => {
            listeners.delete(key);
          };
        },
        send: (channel: string, message: unknown) => {
          sendSpy(channel, message);
          const env = message as RequestEnvelope;
          queueMicrotask(() => {
            listeners.get(`${channel}.reply:${env.id}`)?.({
              id: env.id,
              ok: true,
              result: { from: label },
            } satisfies ReplyEnvelope);
          });
        },
      } satisfies IpcBridge;
    };

    const host = globalThis as { electrobun?: unknown };
    host.electrobun = makeEchoBridge("bridge-a", bridgeASend);
    expect(isIpcBridgeAvailable()).toBe(true);
    await expect(callIpc(contract, { v: 1 })).resolves.toEqual({
      from: "bridge-a",
    });
    expect(bridgeASend).toHaveBeenCalledTimes(1);

    delete host.electrobun;
    expect(isIpcBridgeAvailable()).toBe(false);
    await expect(callIpc(contract, { v: 2 })).rejects.toThrow(
      /Electrobun IPC bridge not available/,
    );
    expect(bridgeASend).toHaveBeenCalledTimes(1);

    host.electrobun = { send: "not-a-fn" };
    expect(isIpcBridgeAvailable()).toBe(false);
    await expect(callIpc(contract, { v: 3 })).rejects.toThrow(
      /Electrobun IPC bridge not available/,
    );
    expect(bridgeASend).toHaveBeenCalledTimes(1);

    host.electrobun = makeEchoBridge("bridge-b", bridgeBSend);
    expect(isIpcBridgeAvailable()).toBe(true);
    await expect(callIpc(contract, { v: 4 })).resolves.toEqual({
      from: "bridge-b",
    });
    expect(bridgeBSend).toHaveBeenCalledTimes(1);
    expect(bridgeASend).toHaveBeenCalledTimes(1);
  });
});
