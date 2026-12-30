/**
 * Covers browser sync host errors from interrupted and invalid response bodies.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient";
// oxlint-disable-next-line no-restricted-imports -- sync package has no path alias yet
import { bindCrud, type SyncHost } from "../../../../packages/shared/sync/src/bindCrud/bindCrud.ts";
import { installBrowserSyncHost } from "./installBrowserSyncHost";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient";

const globals = globalThis as Partial<
  Record<typeof SYNC_TEST_HOST_GLOBAL_KEY, SyncTestHostRegistry>
>;

afterEach(() => {
  vi.unstubAllGlobals();
  delete globals[SYNC_TEST_HOST_GLOBAL_KEY];
});

function _installHostWithMockFetch(mockFetch: typeof fetch): SyncHost {
  vi.stubGlobal("fetch", mockFetch);
  installBrowserSyncHost({
    url: "http://127.0.0.1:41234",
    pageToken: "test-page-token",
    tables: ["comments"],
    globalKey: SYNC_TEST_HOST_GLOBAL_KEY,
  });
  const host = globals[SYNC_TEST_HOST_GLOBAL_KEY]?.getHostForTable("comments");
  if (host === undefined) {
    throw new Error("Expected a sync host for comments.");
  }
  return host;
}

describe("installBrowserSyncHost response classification", () => {
  it("reports a failed body read as transport_error through bindCrud", async () => {
    const host = _installHostWithMockFetch(
      vi.fn(async () => {
        return new Response(
          new ReadableStream({
            start: (controller) => {
              controller.error(new TypeError("body stream aborted"));
            },
          }),
        );
      }),
    );
    const bound = bindCrud(
      { modelName: "Comment", tableName: "comments", dbTablePrimaryKey: "id" },
      host,
    );

    await expect.soft(host.request({ table: "comments" })).rejects.toMatchObject({
      code: "transport_error",
    });
    await expect(
      bound.insert({
        data: {
          id: "11111111-1111-4111-8111-111111111111",
          workspace_id: "22222222-2222-4222-8222-222222222222",
        },
      }),
    ).rejects.toMatchObject({ code: "transport_error", table: "comments" });
  });

  it("reports invalid JSON as host_protocol_error", async () => {
    const host = _installHostWithMockFetch(
      vi.fn(async () => {
        return new Response("{not-json");
      }),
    );

    await expect(host.request({ table: "comments" })).rejects.toMatchObject({
      code: "host_protocol_error",
      status: 200,
    });
  });
});
