import { runInNewContext } from "node:vm";
import { prop } from "@utils/objects/hofs/prop/prop";
import { afterEach, describe, expect, it, vi } from "vitest";
import { callIpc, __setIpcBridgeForTests } from "$/platform/ipc/client";
import { defineIpcContract } from "$/platform/ipc/contracts/defineIpcContract";
import { createIpcServerApiClient } from "$/ServerApiClient/createIpcServerApiClient";
import { DESKTOP_IPC_BRIDGE_SCRIPT } from "./desktopIpcBridgeScript";
import type { IpcBridge } from "$/platform/ipc/client";
import type { ReplyEnvelope, RequestEnvelope } from "$/platform/ipc/envelopes";

type _BridgeMessage<T> = { channel: string; message: T };

function _installBridge() {
  const document = new EventTarget();
  const window: { electrobun?: IpcBridge } = {};
  const requests: Array<_BridgeMessage<RequestEnvelope>> = [];
  document.addEventListener("ava-ipc-out", (event) => {
    const { detail } = event as CustomEvent<_BridgeMessage<RequestEnvelope>>;
    requests.push(detail);
  });
  runInNewContext(DESKTOP_IPC_BRIDGE_SCRIPT, { window, document, CustomEvent });
  __setIpcBridgeForTests(window.electrobun);
  return {
    requests,
    document,
    bridge: window.electrobun!,
    receive: (detail: _BridgeMessage<ReplyEnvelope>) => {
      document.dispatchEvent(new CustomEvent("ava-ipc-in", { detail }));
    },
  };
}

describe("desktopIpcBridgeScript", () => {
  afterEach(() => {
    __setIpcBridgeForTests(undefined);
  });

  it.each([
    { order: [0, 1], scenario: "original search returns first" },
    { order: [1, 0], scenario: "replacement search returns first" },
  ])("settles both overlapping requests when $scenario", async ({ order }) => {
    const { requests, receive } = _installBridge();
    const contract = defineIpcContract<{ text: string }, { label: string }>(
      "geocode",
    );
    const original = callIpc(contract, { text: "A" });
    const replacement = callIpc(contract, { text: "B" });
    const settled = Promise.allSettled([original, replacement]);

    order.forEach((index) => {
      const request = requests[index]!;
      receive({
        channel: "geocode.reply",
        message: {
          id: request.message.id,
          ok: true,
          result: { label: index === 0 ? "A" : "B" },
        },
      });
    });

    expect(requests.map(prop("message.payload"))).toEqual([
      { text: "A" },
      { text: "B" },
    ]);
    expect(await settled).toEqual([
      { status: "fulfilled", value: { label: "A" } },
      { status: "fulfilled", value: { label: "B" } },
    ]);
  });

  it("keeps listening after an unrelated or duplicate reply", async () => {
    const { requests, receive } = _installBridge();
    const contract = defineIpcContract<{ text: string }, { label: string }>(
      "geocode",
    );
    const original = callIpc(contract, { text: "A" });
    const replacement = callIpc(contract, { text: "B" });
    const settled = Promise.allSettled([original, replacement]);

    receive({
      channel: "geocode.reply",
      message: { id: "stale-request", ok: true, result: { label: "Stale" } },
    });
    const replacementId = requests[1]!.message.id;
    const replacementReply: ReplyEnvelope = {
      id: replacementId,
      ok: true,
      result: { label: "B" },
    };
    receive({ channel: "other.reply", message: replacementReply });
    receive({ channel: "geocode.reply", message: replacementReply });
    receive({ channel: "geocode.reply", message: replacementReply });
    receive({
      channel: "geocode.reply",
      message: {
        id: requests[0]!.message.id,
        ok: false,
        error: "original failed",
      },
    });

    expect(await settled).toEqual([
      { status: "rejected", reason: new Error("original failed") },
      { status: "fulfilled", value: { label: "B" } },
    ]);
  });

  it("disposes an aborted geocode listener without a reply and ignores a stale reply", async () => {
    const { requests, document, receive } = _installBridge();
    const remove = vi.spyOn(document, "removeEventListener");
    const client = createIpcServerApiClient();
    const controller = new AbortController();
    const pending = client.invokeFunction({
      route: "geocode/search",
      method: "POST",
      body: JSON.stringify({ text: "A" }),
      signal: controller.signal,
    });
    const settled = pending.catch((error: unknown) => {
      return error;
    });
    expect(requests[0]?.message.payload).not.toHaveProperty("signal");
    controller.abort();
    expect(remove).toHaveBeenCalledWith("ava-ipc-in", expect.any(Function));
    expect(await settled).toMatchObject({ status: 0 });

    const replacement = client.invokeFunction({
      route: "geocode/search",
      method: "POST",
      body: JSON.stringify({ text: "B" }),
    });
    receive({
      channel: "serverApi.invokeFunction.reply",
      message: {
        id: requests[0]!.message.id,
        ok: true,
        result: { status: 200, data: { candidates: ["stale"] } },
      },
    });
    expect(remove).toHaveBeenCalledTimes(1);
    receive({
      channel: "serverApi.invokeFunction.reply",
      message: {
        id: requests[1]!.message.id,
        ok: true,
        result: { status: 200, data: { candidates: [] } },
      },
    });
    await expect(replacement).resolves.toEqual({ candidates: [] });
  });

  it("never registers or sends a pre-aborted geocode request", async () => {
    const { requests, document } = _installBridge();
    const add = vi.spyOn(document, "addEventListener");
    const controller = new AbortController();
    controller.abort();
    const pending = createIpcServerApiClient().invokeFunction({
      route: "geocode/search",
      method: "POST",
      body: "{}",
      signal: controller.signal,
    });
    const settled = pending.catch((error: unknown) => {
      return error;
    });
    expect(requests).toHaveLength(0);
    expect(add).not.toHaveBeenCalled();
    expect(await settled).toMatchObject({ status: 0 });
  });

  it("consumes a matching request listener exactly once", () => {
    const { bridge, receive } = _installBridge();
    const received: unknown[] = [];
    bridge.once(
      "geocode.reply",
      (message) => {
        received.push(message);
      },
      "matching-id",
    );
    const matching = { id: "matching-id", ok: true };
    receive({
      channel: "geocode.reply",
      message: { id: "stale-id", ok: true },
    });
    receive({ channel: "geocode.reply", message: matching });
    receive({ channel: "geocode.reply", message: matching });
    expect(received).toEqual([matching]);
  });

  it("delivers only the first matching event to a one-time listener without a request ID", () => {
    const { bridge, receive } = _installBridge();
    const received: unknown[] = [];
    bridge.once("event", (message) => {
      received.push(message);
    });
    const first = { id: "one", ok: true };
    receive({ channel: "other", message: first });
    receive({ channel: "event", message: first });
    receive({ channel: "event", message: { id: "two", ok: false } });
    expect(received).toEqual([first]);
  });
});
