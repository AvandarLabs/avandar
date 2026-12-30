/**
 * Covers Node sync host client errors from interrupted and invalid response
 * bodies.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SyncTestHostRequestError } from "../SyncTestHostRequestError";
import { SyncTestHostClient } from "./SyncTestHostClient";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SyncTestHostClient.fetchSyncHostJson", () => {
  it("reports a failed body read as a transport_error request error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(
          new ReadableStream({
            start: (controller) => {
              controller.error(new TypeError("socket closed mid-body"));
            },
          }),
        );
      }),
    );

    const promise = SyncTestHostClient.fetchSyncHostJson({
      url: "http://127.0.0.1:41234/status",
      method: "GET",
      tokenHeader: "X-Sync-Host-Token",
      token: "page-token",
    });
    await expect(promise).rejects.toBeInstanceOf(SyncTestHostRequestError);
    await expect(promise).rejects.toMatchObject({ code: "transport_error" });
  });

  it("reports invalid JSON as host_protocol_error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response("not-json");
      }),
    );

    await expect(
      SyncTestHostClient.fetchSyncHostJson({
        url: "http://127.0.0.1:41234/status",
        method: "GET",
        tokenHeader: "X-Sync-Host-Token",
        token: "page-token",
      }),
    ).rejects.toMatchObject({ code: "host_protocol_error", status: 200 });
  });
});
