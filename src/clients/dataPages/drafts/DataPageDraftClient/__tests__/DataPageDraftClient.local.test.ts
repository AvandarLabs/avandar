import "./DataPageDraftClient.local.cacheCases";
import "fake-indexeddb/auto";
import { get } from "idb-keyval";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineDraftRevisions } from "../../OfflineDraftRevisions/OfflineDraftRevisions";
import {
  createTestClient,
  DATA_PAGE_ID,
  USER_ID,
} from "./DataPageDraftClientTestFixtures";
import type { DataPage } from "$/models/DataPage/DataPage";

const BASE = "data_page_id,document,revision,updated_at,updated_by";

const ENRICHED = `${BASE},data_pages(page_type)`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("local drafts", () => {
  it("reads only the signed-in account's newest cached document", async () => {
    const url = ({
      id,
      account,
      projection,
    }: Readonly<{ id: string; account: string; projection: string }>) => {
      return `https://example.test/data_pages__drafts?data_page_id=eq.${id}&__avandar_draft_account=${account}&select=${projection}`;
    };
    const entries = [
      [
        url({ id: DATA_PAGE_ID, account: USER_ID, projection: BASE }),
        { document: { value: "old" }, revision: 1 },
      ],
      [
        url({ id: DATA_PAGE_ID, account: USER_ID, projection: ENRICHED }),
        { document: { value: "new" }, revision: 2 },
      ],
      [
        url({ id: DATA_PAGE_ID, account: USER_ID, projection: "data_page_id" }),
        [{ data_page_id: DATA_PAGE_ID }],
      ],
      [
        url({ id: "other", account: "another-account", projection: ENRICHED }),
        { document: { value: "secret" }, revision: 3 },
      ],
      [
        url({
          id: "other",
          account: "another-account",
          projection: "data_page_id",
        }),
        [{ data_page_id: "other" }],
      ],
      [
        url({ id: "refusal", account: USER_ID, projection: ENRICHED }),
        { code: "denied" },
      ],
      [url({ id: "empty", account: USER_ID, projection: ENRICHED }), []],
      [
        `https://example.test/data_pages__drafts?__avandar_draft_account=${USER_ID}`,
        [{ title: "summary" }],
      ],
    ] as const;
    const cache = {
      keys: async () => {
        return entries.map(([key]) => {
          return new Request(key);
        });
      },
      match: async (request: Request) => {
        const found = entries.find(([key]) => {
          return key === request.url;
        });
        return found ? new Response(JSON.stringify(found[1])) : undefined;
      },
    };
    vi.stubGlobal("caches", {
      has: async () => {
        return true;
      },
      open: async () => {
        return cache;
      },
    });
    const { client } = createTestClient();
    expect(await client.getLocalDrafts()).toEqual(
      new Map([[DATA_PAGE_ID, { value: "new" }]]),
    );
  });
  it("returns an empty map when cache storage is unavailable or throws", async () => {
    const { client } = createTestClient();
    vi.stubGlobal("caches", undefined);
    expect(await client.getLocalDrafts()).toEqual(new Map());
    vi.stubGlobal("caches", {
      has: async () => {
        throw new Error("blocked");
      },
    });
    expect(await client.getLocalDrafts()).toEqual(new Map());
  });

  it("lists only cached copies at or above the latest confirmed save", async () => {
    const dataPageId = "34000000-0000-4000-8000-000000000012" as DataPage.Id;
    const saved = { dataPageId, accountId: USER_ID };
    await Promise.all([
      OfflineDraftRevisions.record({ ...saved, revision: 3 }),
      OfflineDraftRevisions.record({ ...saved, revision: 2 }),
    ]);
    expect(
      await get(`avandar:data-page-saved-revision:${USER_ID}:${dataPageId}`),
    ).toBe(3);
    const key = new URL("https://example.test/rest/v1/data_pages__drafts");
    key.searchParams.set("data_page_id", `eq.${dataPageId}`);
    key.searchParams.set("__avandar_draft_account", USER_ID);
    key.searchParams.set("select", ENRICHED);
    const existenceKey = new URL(key);
    existenceKey.searchParams.set("select", "data_page_id");
    let revision = 2;
    const cache = {
      keys: async () => {
        return [new Request(key), new Request(existenceKey)];
      },
      match: async (request: Request) => {
        if (request.url === existenceKey.href) {
          return new Response(JSON.stringify([{ data_page_id: dataPageId }]));
        }
        return new Response(
          JSON.stringify({ document: { revision }, revision }),
        );
      },
    };
    vi.stubGlobal("caches", {
      has: async () => {
        return true;
      },
      open: async () => {
        return cache;
      },
    });
    const { client } = createTestClient();
    expect(await client.getLocalDrafts()).toEqual(new Map());
    revision = 3;
    expect(await client.getLocalDrafts()).toEqual(
      new Map([[dataPageId, { revision: 3 }]]),
    );
  });

  it.each(["write", "read"] as const)(
    "rejects a stale cached draft in a fresh context when the IndexedDB %s fails",
    async (failure) => {
      const dataPageId = crypto.randomUUID() as DataPage.Id;
      const saved = { dataPageId, accountId: USER_ID };
      const cacheEntries = new Map<string, Map<string, Response>>();
      const draftKey = new URL(
        "https://example.test/rest/v1/data_pages__drafts",
      );
      draftKey.searchParams.set("data_page_id", `eq.${dataPageId}`);
      draftKey.searchParams.set("__avandar_draft_account", USER_ID);
      draftKey.searchParams.set("select", ENRICHED);
      const existenceKey = new URL(draftKey);
      existenceKey.searchParams.set("select", "data_page_id");
      const draft = (revision: number) => {
        return new Response(
          JSON.stringify({ document: { revision }, revision }),
        );
      };
      const draftEntries = new Map([
        [draftKey.href, draft(1)],
        [
          existenceKey.href,
          new Response(JSON.stringify([{ data_page_id: dataPageId }])),
        ],
      ]);
      cacheEntries.set("supabase-drafts", draftEntries);
      vi.stubGlobal("caches", {
        has: async (name: string) => {
          return cacheEntries.has(name);
        },
        open: async (name: string) => {
          const entries = cacheEntries.get(name) ?? new Map<string, Response>();
          cacheEntries.set(name, entries);
          return {
            put: async (url: string | URL, response: Response) => {
              entries.set(String(url), response);
            },
            keys: async (url?: string | URL) => {
              return Array.from(entries.keys(), (key) => {
                return new Request(key);
              }).filter((key) => {
                return (
                  url === undefined || key.url.split("?")[0] === String(url)
                );
              });
            },
            match: async (request: Request) => {
              return entries.get(request.url)?.clone();
            },
            delete: async (request: Request) => {
              return entries.delete(request.url);
            },
          };
        },
      });
      const write =
        failure === "write"
          ? vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
              throw new DOMException(
                "IndexedDB write blocked",
                "QuotaExceededError",
              );
            })
          : undefined;
      try {
        await OfflineDraftRevisions.record({ ...saved, revision: 3 });
        await OfflineDraftRevisions.record({ ...saved, revision: 2 });
      } finally {
        write?.mockRestore();
      }
      if (failure === "read") {
        expect(
          await get(
            `avandar:data-page-saved-revision:${USER_ID}:${dataPageId}`,
          ),
        ).toBe(3);
      }
      vi.resetModules();
      const fresh = await import("./DataPageDraftClientTestFixtures");
      const { client } = fresh.createTestClient();
      const readFromStore = IDBObjectStore.prototype.get;
      const read =
        failure === "read"
          ? vi
              .spyOn(IDBObjectStore.prototype, "get")
              .mockImplementation(function (this: IDBObjectStore, key) {
                const request = readFromStore.call(this, key);
                this.transaction.abort();
                return request;
              })
          : undefined;
      try {
        expect(draftEntries.has(draftKey.href)).toBe(true);
        expect(await client.getLocalDrafts()).toEqual(new Map());
        draftEntries.set(draftKey.href, draft(2));
        expect(await client.getLocalDrafts()).toEqual(new Map());
        draftEntries.set(draftKey.href, draft(3));
        expect(await client.getLocalDrafts()).toEqual(
          new Map([[dataPageId, { revision: 3 }]]),
        );
      } finally {
        read?.mockRestore();
      }
    },
  );
});

it("reads desktop documents only for the local mirror owner", async () => {
  const { getDesktopDraftFixture } =
    await import("./DataPageDraftDesktopFixture");
  const { db, harness, accountState } = getDesktopDraftFixture();
  db.prepare(
    "insert into data_pages__drafts (data_page_id, document, revision, updated_at) values (?, ?, ?, ?)",
  ).run(DATA_PAGE_ID, JSON.stringify({ title: "local" }), 1, "today");
  expect(await harness.client.getLocalDrafts()).toEqual(
    new Map([[DATA_PAGE_ID, { title: "local" }]]),
  );
  accountState.sessionUserId = "other";
  await expect(harness.client.getLocalDrafts()).rejects.toThrow();
});
