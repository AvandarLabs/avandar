/** Draft cache ownership survives Workbox's serialization into the worker. */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import * as fakeIndexedDb from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { makeDraftRuntimeCachingFromSupabaseApiUrl } from "./makeDraftRuntimeCachingFromSupabaseApiUrl";
import type { VitePWAOptions } from "vite-plugin-pwa";

const DRAFT_URL =
  "https://example.test/rest/v1/data_pages__drafts?select=data_page_id%2Cdocument%2Crevision%2Cdata_pages%28page_type%29&data_page_id=eq.page";

function _request({
  account,
  refresh = 1,
  url = DRAFT_URL,
}: {
  account: string | undefined;
  refresh?: number;
  url?: string;
}): Request {
  return new Request(url, {
    headers:
      account === undefined
        ? {}
        : {
            authorization: `Bearer e30.${btoa(JSON.stringify({ sub: account, exp: refresh }))}.signature`,
          },
  });
}

describe("makeDraftRuntimeCachingFromSupabaseApiUrl", () => {
  it("matches draft reads and leaves other REST routes alone", () => {
    const route = makeDraftRuntimeCachingFromSupabaseApiUrl(
      "https://example.test",
    );
    expect(route.urlPattern.test(DRAFT_URL)).toBe(true);
    expect(
      route.urlPattern.test(
        "https://example.test/rest/v1/data_pages__drafts_other",
      ),
    ).toBe(false);
    expect(
      route.urlPattern.test("https://exampleXtest/rest/v1/data_pages__drafts"),
    ).toBe(false);
    expect(route.handler).toBe("NetworkFirst");
    expect(route.options).not.toHaveProperty("networkTimeoutSeconds");
  });

  it("uses the same account key after a token refresh and different keys for other accounts", async () => {
    const plugin = makeDraftRuntimeCachingFromSupabaseApiUrl(
      "https://example.test",
    ).options.plugins[0];
    const key = (request: Request) => {
      return plugin.cacheKeyWillBeUsed({ request, state: {} });
    };
    expect(await key(_request({ account: "account-a" }))).toBe(
      await key(_request({ account: "account-a", refresh: 2 })),
    );
    expect(await key(_request({ account: "account-a" }))).not.toBe(
      await key(_request({ account: "account-b" })),
    );
    expect(await key(_request({ account: "account-a" }))).not.toContain(
      "signature",
    );
  });

  it.each([
    _request({ account: undefined }),
    new Request(DRAFT_URL, { headers: { authorization: "Bearer invalid" } }),
  ])(
    "refuses to read or write cached drafts without an identifiable session",
    async (request) => {
      const plugin = makeDraftRuntimeCachingFromSupabaseApiUrl(
        "https://example.test",
      ).options.plugins[0];
      const state = {};
      await plugin.cacheKeyWillBeUsed({ request, state });
      const response = new Response("private draft");
      expect(await plugin.cacheWillUpdate({ response, state })).toBeNull();
      expect(
        await plugin.cachedResponseWillBeUsed({
          cachedResponse: response,
          state,
        }),
      ).toBeUndefined();
    },
  );

  it("serves only the account's own offline draft in the generated worker", async () => {
    const requireHere = createRequire(import.meta.url);
    const requireFromPwa = createRequire(
      requireHere.resolve("vite-plugin-pwa"),
    );
    const { generateSW } = createPartialDoubleForTest<{
      generateSW: (
        options: NonNullable<VitePWAOptions["workbox"]>,
      ) => Promise<unknown>;
    }>(requireFromPwa("workbox-build"));
    const directory = await mkdtemp(join(tmpdir(), "draft-worker-"));
    try {
      await generateSW({
        globDirectory: directory,
        globPatterns: [],
        swDest: join(directory, "sw.js"),
        mode: "production",
        inlineWorkboxRuntime: true,
        runtimeCaching: [
          makeDraftRuntimeCachingFromSupabaseApiUrl("https://example.test"),
        ],
      });
      const source = await readFile(join(directory, "sw.js"), "utf8");
      const listeners = new Map<string, (event: unknown) => void>();
      const entries = new Map<string, Response>();
      const cacheChanges: unknown[] = [];
      let beforePut: (() => Promise<void>) | undefined;
      const cache = {
        match: async (request: Request | string) => {
          return entries
            .get(typeof request === "string" ? request : request.url)
            ?.clone();
        },
        put: async (request: Request, response: Response) => {
          await beforePut?.();
          entries.set(request.url, response.clone());
        },
        delete: async (request: Request) => {
          return entries.delete(request.url);
        },
        keys: async () => {
          return Array.from(entries.keys()).map((url) => {
            return new Request(url);
          });
        },
      };
      let online = true;
      let answer = new Response(
        JSON.stringify({ document: "account-a draft" }),
      );
      let nextFetch: (() => Promise<Response>) | undefined;
      const self = {
        location: new URL("https://app.example.test/sw.js"),
        addEventListener: (
          type: string,
          listener: (event: unknown) => void,
        ) => {
          return listeners.set(type, listener);
        },
        registration: { scope: "https://app.example.test/" },
        caches: {
          open: async () => {
            return cache;
          },
          match: cache.match,
        },
      };
      runInNewContext(source, {
        ...fakeIndexedDb,
        self,
        location: self.location,
        URL,
        Request,
        Response,
        Headers,
        atob,
        FetchEvent: Event,
        ExtendableEvent: Event,
        BroadcastChannel: function () {
          return {
            postMessage(message: unknown) {
              cacheChanges.push(message);
            },
            close() {},
          };
        },
        setTimeout,
        clearTimeout,
        console,
        caches: self.caches,
        fetch: async () => {
          if (!online) {
            throw new TypeError("Offline");
          }
          const delayed = nextFetch;
          nextFetch = undefined;
          if (delayed) {
            return delayed();
          }
          return answer.clone();
        },
      });
      const read = async (request: Request): Promise<Response | undefined> => {
        const fetchEvent: { response?: Promise<Response> } = {};
        const waits: Array<Promise<unknown>> = [];
        listeners.get("fetch")?.({
          request,
          respondWith: (result: Promise<Response>) => {
            fetchEvent.response = result;
          },
          waitUntil: (result: Promise<unknown>) => {
            waits.push(result);
          },
        });
        try {
          return await fetchEvent.response;
        } finally {
          await Promise.allSettled(waits);
        }
      };
      expect(
        await (await read(_request({ account: "account-a" })))?.json(),
      ).toEqual({
        document: "account-a draft",
      });
      online = false;
      expect(
        await (
          await read(_request({ account: "account-a", refresh: 2 }))
        )?.json(),
      ).toEqual({
        document: "account-a draft",
      });
      await expect(read(_request({ account: "account-b" }))).rejects.toThrow();
      await expect(read(_request({ account: undefined }))).rejects.toThrow();

      online = true;
      const expectCacheChangeAfterPut = async (request: Request) => {
        cacheChanges.length = 0;
        const putStarted = Promise.withResolvers<void>();
        const putCanFinish = Promise.withResolvers<void>();
        beforePut = () => {
          putStarted.resolve();
          return putCanFinish.promise;
        };
        const refresh = read(request);
        await putStarted.promise;
        try {
          expect(cacheChanges).toEqual([]);
        } finally {
          putCanFinish.resolve();
          await refresh;
          beforePut = undefined;
        }
        expect(cacheChanges).toEqual([
          { accountId: "account-a", dataPageId: "page" },
        ]);
      };
      await expectCacheChangeAfterPut(_request({ account: "account-a" }));

      const existenceUrl = new URL(DRAFT_URL);
      existenceUrl.searchParams.set("select", "data_page_id");
      const existence = _request({
        account: "account-a",
        url: existenceUrl.href,
      });
      for (const [body, status] of [
        ['[{"data_page_id":"page"}]', 200],
        ["[]", 200],
        ["Forbidden", 403],
      ] as const) {
        online = true;
        answer = new Response(body, { status });
        await expectCacheChangeAfterPut(existence);
        online = false;
        const cached = await read(existence);
        expect(cached?.status).toBe(status);
        expect(await cached?.text()).toBe(body);
      }
      await expect(
        read(_request({ account: "account-b", url: existenceUrl.href })),
      ).rejects.toThrow();

      online = true;
      const olderRequestStarted = Promise.withResolvers<void>();
      const olderReply = Promise.withResolvers<Response>();
      nextFetch = () => {
        olderRequestStarted.resolve();
        return olderReply.promise;
      };
      const olderRead = read(_request({ account: "account-a" }));
      await olderRequestStarted.promise;
      answer = new Response(
        JSON.stringify([{ document: "newer draft", revision: 3 }]),
      );
      await read(_request({ account: "account-a" }));
      olderReply.resolve(
        new Response(
          JSON.stringify([{ document: "older draft", revision: 2 }]),
        ),
      );
      await olderRead;
      online = false;
      expect(
        await (await read(_request({ account: "account-a" })))?.json(),
      ).toEqual([{ document: "newer draft", revision: 3 }]);

      online = true;
      answer = new Response("Forbidden", { status: 403 });
      expect((await read(_request({ account: "account-a" })))?.status).toBe(
        403,
      );
      online = false;
      expect((await read(_request({ account: "account-a" })))?.status).toBe(
        403,
      );

      online = true;
      answer = new Response("[]");
      expect(
        await (await read(_request({ account: "account-a" })))?.json(),
      ).toEqual([]);
      online = false;
      expect(
        await (await read(_request({ account: "account-a" })))?.json(),
      ).toEqual([]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
